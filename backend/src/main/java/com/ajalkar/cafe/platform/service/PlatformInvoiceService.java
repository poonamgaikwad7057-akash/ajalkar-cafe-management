package com.ajalkar.cafe.platform.service;

import com.ajalkar.cafe.entity.CafeBranch;
import com.ajalkar.cafe.entity.CafeBusiness;
import com.ajalkar.cafe.exception.ResourceNotFoundException;
import com.ajalkar.cafe.platform.dto.PlatformPaymentDto;
import com.ajalkar.cafe.platform.entity.PlatformInvoice;
import com.ajalkar.cafe.platform.entity.PlatformPayment;
import com.ajalkar.cafe.platform.entity.PlatformSetting;
import com.ajalkar.cafe.platform.entity.Product;
import com.ajalkar.cafe.platform.entity.SubscriptionPlan;
import com.ajalkar.cafe.platform.repository.PlatformInvoiceRepository;
import com.ajalkar.cafe.platform.repository.PlatformSettingRepository;
import com.ajalkar.cafe.platform.repository.ProductRepository;
import com.ajalkar.cafe.platform.repository.SubscriptionPlanRepository;
import com.ajalkar.cafe.repository.CafeBranchRepository;
import com.ajalkar.cafe.repository.CafeBusinessRepository;
import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class PlatformInvoiceService {

    private final PlatformInvoiceRepository invoiceRepository;
    private final CafeBusinessRepository businessRepository;
    private final CafeBranchRepository branchRepository;
    private final ProductRepository productRepository;
    private final SubscriptionPlanRepository planRepository;
    private final PlatformSettingRepository settingRepository;

    @Transactional
    public PlatformInvoice ensureInvoiceForPayment(PlatformPayment payment) {
        Optional<PlatformInvoice> existing = invoiceRepository.findByPaymentId(payment.getId());
        if (existing.isPresent()) {
            return existing.get();
        }

        CafeBusiness biz = businessRepository.findById(payment.getBusinessId()).orElse(null);
        CafeBranch branch = branchRepository.findById(payment.getBranchId()).orElse(null);
        Product prod = productRepository.findById(payment.getProductId()).orElse(null);
        SubscriptionPlan plan = planRepository.findById(payment.getPlanId()).orElse(null);

        String platformGstin = getSetting("gst.platform_gstin", "27ABCDE1234F1Z5");
        String platformStateCode = getSetting("gst.platform_state_code", "27");
        String bizGstin = biz != null ? biz.getGstin() : null;
        String bizStateCode = (bizGstin != null && bizGstin.length() >= 2) ? bizGstin.substring(0, 2) : platformStateCode;
        boolean interState = payment.getIgstAmount() != null && payment.getIgstAmount().signum() > 0;
        String placeOfSupply = biz != null && biz.getState() != null ? bizStateCode + " - " + biz.getState() : platformStateCode + " - Maharashtra";

        String invNo = generateUniqueInvoiceNumber();
        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);

        PlatformInvoice invoice = PlatformInvoice.builder()
                .invoiceNumber(invNo)
                .paymentId(payment.getId())
                .businessId(payment.getBusinessId())
                .branchId(payment.getBranchId())
                .subscriptionId(payment.getSubscriptionId())
                .productName(prod != null ? prod.getName() : "Cafe Management System")
                .planName(plan != null ? plan.getName() : "Subscription Plan")
                .businessName(biz != null ? biz.getBusinessName() : "Business #" + payment.getBusinessId())
                .branchName(branch != null ? branch.getBranchName() : "Branch #" + payment.getBranchId())
                .businessGstin(bizGstin)
                .platformGstin(platformGstin)
                .placeOfSupply(placeOfSupply)
                .isInterState(interState)
                .baseAmount(payment.getBaseAmount())
                .discountAmount(payment.getDiscountAmount())
                .taxableAmount(payment.getTaxableAmount())
                .gstRate(payment.getGstRate())
                .cgstAmount(payment.getCgstAmount())
                .sgstAmount(payment.getSgstAmount())
                .igstAmount(payment.getIgstAmount())
                .finalAmount(payment.getTotalAmount())
                .paymentStatus(payment.getStatus())
                .transactionId(payment.getGatewayPaymentId() != null ? payment.getGatewayPaymentId() : payment.getPaymentRef())
                .issuedAtUtc(nowUtc)
                .dueDateUtc(nowUtc)
                .build();

        return invoiceRepository.save(invoice);
    }

    @Transactional(readOnly = true)
    public Page<PlatformPaymentDto.InvoiceSummary> listInvoices(Long businessId, String search, int page, int size) {
        String q = search != null ? search.trim().toLowerCase() : "";
        List<PlatformInvoice> filtered = invoiceRepository.findAll().stream()
                .filter(i -> businessId == null || businessId.equals(i.getBusinessId()))
                .filter(i -> q.isEmpty()
                        || i.getInvoiceNumber().toLowerCase().contains(q)
                        || i.getBusinessName().toLowerCase().contains(q)
                        || i.getBranchName().toLowerCase().contains(q))
                .sorted(Comparator.comparing(PlatformInvoice::getId).reversed())
                .toList();

        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        int from = Math.min(safePage * safeSize, filtered.size());
        int to = Math.min(from + safeSize, filtered.size());
        return new PageImpl<>(filtered.subList(from, to).stream().map(this::toDto).toList(),
                PageRequest.of(safePage, safeSize), filtered.size());
    }

    @Transactional(readOnly = true)
    public PlatformPaymentDto.InvoiceSummary getInvoice(Long id) {
        PlatformInvoice inv = invoiceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice not found"));
        return toDto(inv);
    }

    @Transactional(readOnly = true)
    public byte[] generateInvoicePdf(Long id) {
        PlatformInvoice inv = invoiceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice not found"));

        CafeBusiness biz = inv.getBusinessId() != null
                ? businessRepository.findById(inv.getBusinessId()).orElse(null)
                : null;
        SubscriptionPlan plan = null;
        if (inv.getPlanName() != null) {
            plan = planRepository.findAll().stream()
                    .filter(p -> inv.getPlanName().equalsIgnoreCase(p.getName()))
                    .findFirst()
                    .orElse(null);
        }

        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4, 30, 30, 28, 28);
            PdfWriter.getInstance(doc, baos);
            doc.open();

            // Palette matching Super Admin corporate navy theme
            Color navyDark = new Color(15, 39, 77);
            Color navyMid = new Color(20, 55, 110);
            Color accentBlue = new Color(2, 132, 199);
            Color textDark = new Color(15, 23, 42);
            Color textMuted = new Color(71, 85, 105);
            Color borderGray = new Color(203, 213, 225);
            Color rowBorder = new Color(226, 232, 240);
            Color softTint = new Color(248, 250, 252);
            Color totalTint = new Color(239, 246, 255);
            Color successGreen = new Color(5, 150, 105);
            Color warnAmber = new Color(180, 83, 9);

            Font brandFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 16, Color.WHITE);
            Font brandSubFont = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, new Color(203, 213, 225));
            Font invTitleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18, Color.WHITE);
            Font invCopyFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8f, new Color(186, 230, 253));
            Font secHeadFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, navyMid);
            Font thFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, Color.WHITE);
            Font boldFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9f, textDark);
            Font normalFont = FontFactory.getFont(FontFactory.HELVETICA, 8.8f, textDark);
            Font mutedFont = FontFactory.getFont(FontFactory.HELVETICA, 8.2f, textMuted);
            Font totalLabelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10f, navyDark);
            Font totalValFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10.5f, navyDark);

            String companyName = getSetting("platform.company_name", "Ajalkar InfoTech SaaS Platform");
            String companyAddress = getSetting("platform.address", "Pune, Maharashtra, India");
            String companyEmail = getSetting("platform.email", "support@ajalkar.com");
            String supplierGstin = nonBlank(inv.getPlatformGstin(), getSetting("gst.platform_gstin", "27ABCDE1234F1Z5"));

            // ================= 1. TOP CORPORATE HEADER BANNER =================
            PdfPTable headerTable = new PdfPTable(new float[]{1.55f, 1.0f});
            headerTable.setWidthPercentage(100);

            PdfPCell leftHeader = new PdfPCell();
            leftHeader.setBackgroundColor(navyDark);
            leftHeader.setBorder(Rectangle.NO_BORDER);
            leftHeader.setPadding(14);
            leftHeader.addElement(new Paragraph(companyName.toUpperCase(), brandFont));
            Paragraph tagP = new Paragraph("Enterprise Cafe POS & Billing SaaS Platform", brandSubFont);
            tagP.setSpacingBefore(2);
            leftHeader.addElement(tagP);
            Paragraph supLine1 = new Paragraph("GSTIN: " + supplierGstin, brandSubFont);
            supLine1.setSpacingBefore(6);
            leftHeader.addElement(supLine1);
            leftHeader.addElement(new Paragraph(companyAddress + "  |  " + companyEmail, brandSubFont));
            headerTable.addCell(leftHeader);

            PdfPCell rightHeader = new PdfPCell();
            rightHeader.setBackgroundColor(navyDark);
            rightHeader.setBorder(Rectangle.NO_BORDER);
            rightHeader.setPadding(14);
            rightHeader.setHorizontalAlignment(Element.ALIGN_RIGHT);
            rightHeader.setVerticalAlignment(Element.ALIGN_MIDDLE);
            Paragraph taxTitle = new Paragraph("TAX INVOICE", invTitleFont);
            taxTitle.setAlignment(Element.ALIGN_RIGHT);
            rightHeader.addElement(taxTitle);
            Paragraph copySub = new Paragraph("ORIGINAL FOR RECIPIENT", invCopyFont);
            copySub.setAlignment(Element.ALIGN_RIGHT);
            copySub.setSpacingBefore(3);
            rightHeader.addElement(copySub);

            String rawStatus = nonBlank(inv.getPaymentStatus(), "SUCCESS").toUpperCase();
            String badgeText = "SUCCESS".equals(rawStatus) || "PAID".equals(rawStatus) ? "PAID" : rawStatus;
            Color badgeColor = "PAID".equals(badgeText) ? successGreen : warnAmber;
            Font statusBadgeFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, badgeColor);
            Paragraph badgeP = new Paragraph("STATUS: " + badgeText, statusBadgeFont);
            badgeP.setAlignment(Element.ALIGN_RIGHT);
            badgeP.setSpacingBefore(8);
            rightHeader.addElement(badgeP);
            headerTable.addCell(rightHeader);

            headerTable.setSpacingAfter(2);
            doc.add(headerTable);

            // Thin Accent Stripe
            PdfPTable stripe = new PdfPTable(1);
            stripe.setWidthPercentage(100);
            PdfPCell stripeCell = new PdfPCell(new Phrase(" "));
            stripeCell.setFixedHeight(3f);
            stripeCell.setBackgroundColor(accentBlue);
            stripeCell.setBorder(Rectangle.NO_BORDER);
            stripe.addCell(stripeCell);
            stripe.setSpacingAfter(12);
            doc.add(stripe);

            // ================= 2. BILL TO & INVOICE METADATA CARDS =================
            PdfPTable cardsTable = new PdfPTable(new float[]{1.15f, 0.04f, 0.95f});
            cardsTable.setWidthPercentage(100);

            // Left Card: Billed To
            PdfPTable billToBox = new PdfPTable(1);
            billToBox.setWidthPercentage(100);
            PdfPCell btHead = new PdfPCell(new Phrase("BILLED TO (CUSTOMER DETAILS)", secHeadFont));
            btHead.setBackgroundColor(softTint);
            btHead.setBorderColor(borderGray);
            btHead.setBorderWidth(0.75f);
            btHead.setPaddingTop(6);
            btHead.setPaddingBottom(6);
            btHead.setPaddingLeft(8);
            billToBox.addCell(btHead);

            PdfPCell btBody = new PdfPCell();
            btBody.setBorderColor(borderGray);
            btBody.setBorderWidth(0.75f);
            btBody.setPadding(8);
            btBody.addElement(new Paragraph(nonBlank(inv.getBusinessName(), "-"), boldFont));
            if (biz != null && biz.getOwnerName() != null && !biz.getOwnerName().isBlank()) {
                Paragraph ownP = new Paragraph("Attn: " + biz.getOwnerName(), normalFont);
                ownP.setSpacingBefore(2);
                btBody.addElement(ownP);
            }
            Paragraph brP = new Paragraph("Branch / Outlet: " + nonBlank(inv.getBranchName(), "Main Branch"), normalFont);
            brP.setSpacingBefore(2);
            btBody.addElement(brP);

            if (biz != null) {
                List<String> addrParts = new ArrayList<>();
                if (biz.getAddress() != null && !biz.getAddress().isBlank()) addrParts.add(biz.getAddress().trim());
                if (biz.getCity() != null && !biz.getCity().isBlank()) addrParts.add(biz.getCity().trim());
                if (biz.getState() != null && !biz.getState().isBlank()) addrParts.add(biz.getState().trim());
                if (biz.getPinCode() != null && !biz.getPinCode().isBlank()) addrParts.add(biz.getPinCode().trim());
                if (!addrParts.isEmpty()) {
                    Paragraph addrP = new Paragraph(String.join(", ", addrParts), mutedFont);
                    addrP.setSpacingBefore(2);
                    btBody.addElement(addrP);
                }
                List<String> contactParts = new ArrayList<>();
                if (biz.getMobile() != null && !biz.getMobile().isBlank()) contactParts.add("Ph: " + biz.getMobile().trim());
                if (biz.getEmail() != null && !biz.getEmail().isBlank()) contactParts.add(biz.getEmail().trim());
                if (!contactParts.isEmpty()) {
                    Paragraph cP = new Paragraph(String.join("  |  ", contactParts), mutedFont);
                    cP.setSpacingBefore(2);
                    btBody.addElement(cP);
                }
            }
            Paragraph gstinP = new Paragraph("Customer GSTIN: " + nonBlank(inv.getBusinessGstin(), "Unregistered (B2C)"), normalFont);
            gstinP.setSpacingBefore(4);
            btBody.addElement(gstinP);
            Paragraph posP = new Paragraph("Place of Supply: " + nonBlank(inv.getPlaceOfSupply(), "27 - Maharashtra"), normalFont);
            posP.setSpacingBefore(2);
            btBody.addElement(posP);
            billToBox.addCell(btBody);

            PdfPCell leftOuter = new PdfPCell(billToBox);
            leftOuter.setBorder(Rectangle.NO_BORDER);
            leftOuter.setPadding(0);
            cardsTable.addCell(leftOuter);

            PdfPCell spacerCol = new PdfPCell();
            spacerCol.setBorder(Rectangle.NO_BORDER);
            cardsTable.addCell(spacerCol);

            // Right Card: Invoice Metadata
            PdfPTable invMetaBox = new PdfPTable(new float[]{1.0f, 1.35f});
            invMetaBox.setWidthPercentage(100);
            PdfPCell imHead = new PdfPCell(new Phrase("INVOICE SUMMARY", secHeadFont));
            imHead.setColspan(2);
            imHead.setBackgroundColor(softTint);
            imHead.setBorderColor(borderGray);
            imHead.setBorderWidth(0.75f);
            imHead.setPaddingTop(6);
            imHead.setPaddingBottom(6);
            imHead.setPaddingLeft(8);
            invMetaBox.addCell(imHead);

            String issuedIst = inv.getIssuedAtUtc() != null
                    ? inv.getIssuedAtUtc().atZone(ZoneOffset.UTC)
                    .withZoneSameInstant(ZoneId.of("Asia/Kolkata"))
                    .format(DateTimeFormatter.ofPattern("dd MMM yyyy, hh:mm a")) + " IST"
                    : "-";
            String billingCycle = "-";
            if (plan != null) {
                if ("LIFETIME".equalsIgnoreCase(plan.getPlanType())) {
                    billingCycle = "Lifetime License";
                } else if (plan.getDurationMonths() != null && plan.getDurationMonths() > 0) {
                    billingCycle = plan.getDurationMonths() + " Month(s)";
                } else if (plan.getDurationDays() != null && plan.getDurationDays() > 0) {
                    billingCycle = plan.getDurationDays() + " Day(s)";
                }
            }

            addMetaKvRow(invMetaBox, "Invoice No.", nonBlank(inv.getInvoiceNumber(), "-"), mutedFont, boldFont, borderGray);
            addMetaKvRow(invMetaBox, "Invoice Date", issuedIst, mutedFont, normalFont, borderGray);
            addMetaKvRow(invMetaBox, "Payment Ref", nonBlank(inv.getTransactionId(), "-"), mutedFont, normalFont, borderGray);
            addMetaKvRow(invMetaBox, "Gateway", "Razorpay Online", mutedFont, normalFont, borderGray);
            addMetaKvRow(invMetaBox, "Plan Validity", billingCycle, mutedFont, normalFont, borderGray);
            addMetaKvRow(invMetaBox, "SAC Code", "998314 (SaaS)", mutedFont, normalFont, borderGray);

            PdfPCell rightOuter = new PdfPCell(invMetaBox);
            rightOuter.setBorder(Rectangle.NO_BORDER);
            rightOuter.setPadding(0);
            cardsTable.addCell(rightOuter);

            cardsTable.setSpacingAfter(14);
            doc.add(cardsTable);

            // ================= 3. LINE ITEMS TABLE =================
            PdfPTable itemTable = new PdfPTable(new float[]{0.55f, 3.25f, 0.95f, 1.35f, 1.15f, 1.05f, 1.35f});
            itemTable.setWidthPercentage(100);

            String[] itemHeaders = {"#", "Description & Subscription Plan", "SAC", "Outlet", "Base (INR)", "Disc. (INR)", "Taxable (INR)"};
            int[] headerAligns = {Element.ALIGN_CENTER, Element.ALIGN_LEFT, Element.ALIGN_CENTER, Element.ALIGN_LEFT, Element.ALIGN_RIGHT, Element.ALIGN_RIGHT, Element.ALIGN_RIGHT};
            for (int i = 0; i < itemHeaders.length; i++) {
                PdfPCell hc = new PdfPCell(new Phrase(itemHeaders[i], thFont));
                hc.setBackgroundColor(navyMid);
                hc.setBorderColor(navyMid);
                hc.setHorizontalAlignment(headerAligns[i]);
                hc.setVerticalAlignment(Element.ALIGN_MIDDLE);
                hc.setPaddingTop(7);
                hc.setPaddingBottom(7);
                hc.setPaddingLeft(6);
                hc.setPaddingRight(6);
                itemTable.addCell(hc);
            }

            itemTable.addCell(styledCell("1", normalFont, Element.ALIGN_CENTER, rowBorder, Color.WHITE));
            itemTable.addCell(styledCell(nonBlank(inv.getProductName(), "Ajalkar Cafe POS") + "\nPlan: " + nonBlank(inv.getPlanName(), "Subscription"), boldFont, Element.ALIGN_LEFT, rowBorder, Color.WHITE));
            itemTable.addCell(styledCell("998314", normalFont, Element.ALIGN_CENTER, rowBorder, Color.WHITE));
            itemTable.addCell(styledCell(nonBlank(inv.getBranchName(), "All Branches"), normalFont, Element.ALIGN_LEFT, rowBorder, Color.WHITE));
            itemTable.addCell(styledCell(fmtMoney(inv.getBaseAmount()), normalFont, Element.ALIGN_RIGHT, rowBorder, Color.WHITE));
            itemTable.addCell(styledCell(fmtMoney(inv.getDiscountAmount()), normalFont, Element.ALIGN_RIGHT, rowBorder, Color.WHITE));
            itemTable.addCell(styledCell(fmtMoney(inv.getTaxableAmount()), boldFont, Element.ALIGN_RIGHT, rowBorder, Color.WHITE));

            itemTable.setSpacingAfter(14);
            doc.add(itemTable);

            // ================= 4. AMOUNT IN WORDS + GST TOTALS =================
            PdfPTable summaryRow = new PdfPTable(new float[]{1.12f, 0.04f, 0.94f});
            summaryRow.setWidthPercentage(100);

            // Left: Amount in words & Terms
            PdfPTable wordsBox = new PdfPTable(1);
            wordsBox.setWidthPercentage(100);
            PdfPCell wordsCell = new PdfPCell();
            wordsCell.setBorderColor(borderGray);
            wordsCell.setBorderWidth(0.75f);
            wordsCell.setBackgroundColor(softTint);
            wordsCell.setPadding(9);
            wordsCell.addElement(new Paragraph("AMOUNT CHARGEABLE (IN WORDS)", secHeadFont));
            Paragraph wordsText = new Paragraph(amountInWords(inv.getFinalAmount()), boldFont);
            wordsText.setSpacingBefore(3);
            wordsCell.addElement(wordsText);

            Paragraph termsHead = new Paragraph("DECLARATION & TERMS", secHeadFont);
            termsHead.setSpacingBefore(9);
            wordsCell.addElement(termsHead);
            Paragraph termsBody = new Paragraph(
                    "1. Supply of SaaS Software Subscription services (SAC 998314).\n"
                            + "2. Tax is payable on Forward Charge basis.\n"
                            + "3. Subject to Pune, Maharashtra jurisdiction.",
                    mutedFont
            );
            termsBody.setSpacingBefore(3);
            wordsCell.addElement(termsBody);
            wordsBox.addCell(wordsCell);

            PdfPCell wordsOuter = new PdfPCell(wordsBox);
            wordsOuter.setBorder(Rectangle.NO_BORDER);
            wordsOuter.setPadding(0);
            summaryRow.addCell(wordsOuter);

            PdfPCell midSpacer = new PdfPCell();
            midSpacer.setBorder(Rectangle.NO_BORDER);
            summaryRow.addCell(midSpacer);

            // Right: Totals Breakdown Table
            PdfPTable taxTable = new PdfPTable(new float[]{1.3f, 1.0f});
            taxTable.setWidthPercentage(100);
            BigDecimal gstRate = inv.getGstRate() != null ? inv.getGstRate().setScale(2, RoundingMode.HALF_UP) : new BigDecimal("18.00");
            BigDecimal halfRate = gstRate.divide(new BigDecimal("2"), 2, RoundingMode.HALF_UP);

            addTotalRow(taxTable, "Taxable Value", "Rs. " + fmtMoney(inv.getTaxableAmount()), normalFont, normalFont, borderGray, Color.WHITE);
            if (Boolean.TRUE.equals(inv.getIsInterState())) {
                addTotalRow(taxTable, "IGST @ " + stripZeros(gstRate) + "%", "Rs. " + fmtMoney(inv.getIgstAmount()), normalFont, normalFont, borderGray, Color.WHITE);
            } else {
                addTotalRow(taxTable, "CGST @ " + stripZeros(halfRate) + "%", "Rs. " + fmtMoney(inv.getCgstAmount()), normalFont, normalFont, borderGray, Color.WHITE);
                addTotalRow(taxTable, "SGST @ " + stripZeros(halfRate) + "%", "Rs. " + fmtMoney(inv.getSgstAmount()), normalFont, normalFont, borderGray, Color.WHITE);
            }
            addTotalRow(taxTable, "Grand Total (INR)", "Rs. " + fmtMoney(inv.getFinalAmount()), totalLabelFont, totalValFont, navyMid, totalTint);
            addTotalRow(taxTable, "Payment Status", badgeText, mutedFont, FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.8f, badgeColor), borderGray, softTint);

            PdfPCell taxOuter = new PdfPCell(taxTable);
            taxOuter.setBorder(Rectangle.NO_BORDER);
            taxOuter.setPadding(0);
            summaryRow.addCell(taxOuter);

            summaryRow.setSpacingAfter(20);
            doc.add(summaryRow);

            // ================= 5. FOOTER & AUTHORISED SIGNATORY =================
            PdfPTable footerTable = new PdfPTable(new float[]{1.4f, 1.0f});
            footerTable.setWidthPercentage(100);

            PdfPCell footLeft = new PdfPCell();
            footLeft.setBorder(Rectangle.TOP);
            footLeft.setBorderColor(borderGray);
            footLeft.setPaddingTop(10);
            footLeft.addElement(new Paragraph("This is a computer-generated GST Tax Invoice.", boldFont));
            footLeft.addElement(new Paragraph("No physical signature is required. Support: " + companyEmail, mutedFont));
            footerTable.addCell(footLeft);

            PdfPCell footRight = new PdfPCell();
            footRight.setBorder(Rectangle.TOP);
            footRight.setBorderColor(borderGray);
            footRight.setPaddingTop(10);
            Paragraph authFor = new Paragraph("For " + companyName, boldFont);
            authFor.setAlignment(Element.ALIGN_RIGHT);
            footRight.addElement(authFor);
            Paragraph authSign = new Paragraph("Authorised Signatory", mutedFont);
            authSign.setAlignment(Element.ALIGN_RIGHT);
            authSign.setSpacingBefore(14);
            footRight.addElement(authSign);
            footerTable.addCell(footRight);

            doc.add(footerTable);
            doc.close();
            return baos.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate invoice PDF", ex);
        }
    }

    public PlatformPaymentDto.InvoiceSummary toDto(PlatformInvoice inv) {
        return PlatformPaymentDto.InvoiceSummary.builder()
                .id(inv.getId())
                .invoiceNumber(inv.getInvoiceNumber())
                .paymentId(inv.getPaymentId())
                .businessId(inv.getBusinessId())
                .branchId(inv.getBranchId())
                .businessName(inv.getBusinessName())
                .branchName(inv.getBranchName())
                .productName(inv.getProductName())
                .planName(inv.getPlanName())
                .businessGstin(inv.getBusinessGstin())
                .platformGstin(inv.getPlatformGstin())
                .placeOfSupply(inv.getPlaceOfSupply())
                .isInterState(inv.getIsInterState())
                .baseAmount(inv.getBaseAmount())
                .discountAmount(inv.getDiscountAmount())
                .taxableAmount(inv.getTaxableAmount())
                .gstRate(inv.getGstRate())
                .cgstAmount(inv.getCgstAmount())
                .sgstAmount(inv.getSgstAmount())
                .igstAmount(inv.getIgstAmount())
                .finalAmount(inv.getFinalAmount())
                .paymentStatus(inv.getPaymentStatus())
                .transactionId(inv.getTransactionId())
                .issuedAtUtc(inv.getIssuedAtUtc())
                .build();
    }

    private void addMetaKvRow(PdfPTable table, String label, String value, Font labelFont, Font valueFont, Color border) {
        PdfPCell c1 = new PdfPCell(new Phrase(label, labelFont));
        c1.setBorderColor(border);
        c1.setBorderWidth(0.5f);
        c1.setPaddingTop(5);
        c1.setPaddingBottom(5);
        c1.setPaddingLeft(8);
        c1.setPaddingRight(5);
        table.addCell(c1);

        PdfPCell c2 = new PdfPCell(new Phrase(value != null ? value : "-", valueFont));
        c2.setBorderColor(border);
        c2.setBorderWidth(0.5f);
        c2.setHorizontalAlignment(Element.ALIGN_RIGHT);
        c2.setPaddingTop(5);
        c2.setPaddingBottom(5);
        c2.setPaddingLeft(5);
        c2.setPaddingRight(8);
        table.addCell(c2);
    }

    private PdfPCell styledCell(String text, Font f, int align, Color border, Color bg) {
        PdfPCell c = new PdfPCell(new Phrase(text != null ? text : "", f));
        c.setHorizontalAlignment(align);
        c.setVerticalAlignment(Element.ALIGN_MIDDLE);
        c.setBorderColor(border);
        c.setBorderWidth(0.6f);
        c.setBackgroundColor(bg);
        c.setPaddingTop(7);
        c.setPaddingBottom(7);
        c.setPaddingLeft(6);
        c.setPaddingRight(6);
        return c;
    }

    private void addTotalRow(PdfPTable table, String label, String val, Font lFont, Font vFont, Color border, Color bg) {
        PdfPCell c1 = new PdfPCell(new Phrase(label, lFont));
        c1.setBorderColor(border);
        c1.setBorderWidth(0.6f);
        c1.setBackgroundColor(bg);
        c1.setPaddingTop(6);
        c1.setPaddingBottom(6);
        c1.setPaddingLeft(8);
        c1.setPaddingRight(6);
        table.addCell(c1);

        PdfPCell c2 = new PdfPCell(new Phrase(val != null ? val : "0.00", vFont));
        c2.setHorizontalAlignment(Element.ALIGN_RIGHT);
        c2.setBorderColor(border);
        c2.setBorderWidth(0.6f);
        c2.setBackgroundColor(bg);
        c2.setPaddingTop(6);
        c2.setPaddingBottom(6);
        c2.setPaddingLeft(6);
        c2.setPaddingRight(8);
        table.addCell(c2);
    }

    private String nonBlank(String s, String fallback) {
        return (s != null && !s.isBlank()) ? s.trim() : fallback;
    }

    private String fmtMoney(BigDecimal val) {
        BigDecimal safe = (val != null ? val : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        return new DecimalFormat("#,##0.00").format(safe);
    }

    private String stripZeros(BigDecimal val) {
        return val.stripTrailingZeros().toPlainString();
    }

    private String amountInWords(BigDecimal amount) {
        BigDecimal safe = (amount != null ? amount : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        long rupees = safe.longValue();
        int paise = safe.remainder(BigDecimal.ONE).movePointRight(2).intValue();
        String words = rupees == 0 ? "Zero Rupees" : "Rupees " + numberToIndianWords(rupees);
        if (paise > 0) {
            words += " and " + numberToIndianWords(paise) + " Paise";
        }
        return words + " Only";
    }

    private String numberToIndianWords(long n) {
        if (n == 0) return "";
        String[] units = {
                "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
                "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"
        };
        String[] tens = {"", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"};

        StringBuilder sb = new StringBuilder();
        if (n >= 10_000_000) {
            sb.append(numberToIndianWords(n / 10_000_000)).append(" Crore ");
            n %= 10_000_000;
        }
        if (n >= 100_000) {
            sb.append(numberToIndianWords(n / 100_000)).append(" Lakh ");
            n %= 100_000;
        }
        if (n >= 1_000) {
            sb.append(numberToIndianWords(n / 1_000)).append(" Thousand ");
            n %= 1_000;
        }
        if (n >= 100) {
            sb.append(units[(int) (n / 100)]).append(" Hundred ");
            n %= 100;
        }
        if (n > 0) {
            if (n < 20) {
                sb.append(units[(int) n]);
            } else {
                sb.append(tens[(int) (n / 10)]);
                if (n % 10 > 0) sb.append(" ").append(units[(int) (n % 10)]);
            }
        }
        return sb.toString().trim();
    }

    private String generateUniqueInvoiceNumber() {
        String datePart = LocalDateTime.now(ZoneOffset.UTC).format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        long count = invoiceRepository.count() + 1;
        String candidate = "SA-INV-" + datePart + "-" + String.format("%04d", count);
        while (invoiceRepository.findByInvoiceNumber(candidate).isPresent()) {
            count++;
            candidate = "SA-INV-" + datePart + "-" + String.format("%04d", count);
        }
        return candidate;
    }

    private String getSetting(String key, String fallback) {
        return settingRepository.findBySettingKey(key)
                .map(PlatformSetting::getSettingValue)
                .filter(v -> v != null && !v.isBlank())
                .orElse(fallback);
    }
}
