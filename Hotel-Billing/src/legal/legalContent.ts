export const LEGAL_META = {
  appName: 'Ajalkar Cafe Management Software (Ajalkar Cafe POS)',
  companyName: 'Ajalkar InfoTech [Insert Registered Legal Entity Name, e.g., Ajalkar InfoTech Pvt. Ltd.]',
  registeredAddress: '[Insert Registered Office Address, City, State, PIN Code, India]',
  cinOrRegNo: '[Insert CIN / UDYAM / MSME Registration Number]',
  gstinPlaceholder: '[Insert Registered Platform GSTIN]',
  supportEmail: 'support@ajalkar.com',
  grievanceEmail: '[Insert Official Privacy & Grievance Email, e.g., grievance@ajalkar.com]',
  grievanceOfficer: '[Insert Grievance Officer Full Name]',
  grievancePhone: '+91 9625619177',
  websiteUrl: '[Insert Production Website Base URL, e.g., https://app.yourdomain.com]',
  effectiveDate: '26 December 2026',
  lastUpdated: '26 December 2026',
  version: '1.0',
};

export interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocument {
  slug: string;
  title: string;
  subtitle: string;
  badge: string;
  sections: LegalSection[];
}

export const PRIVACY_POLICY_DOC: LegalDocument = {
  slug: 'privacy-policy',
  title: 'Privacy Policy',
  subtitle:
    'Prepared specifically for Ajalkar Cafe Management Software (Web SaaS Application, React Native / Expo Mobile App, Spring Boot APIs, and SQL Server Database) in compliance with India’s Digital Personal Data Protection Act, 2023 (DPDP Act), Google Play User Data Policy, and Apple App Store Privacy Guidelines.',
  badge: `Effective ${LEGAL_META.effectiveDate} • v${LEGAL_META.version}`,
  sections: [
    {
      id: 'controller',
      title: '1. Scope, Data Fiduciary & Contact',
      paragraphs: [
        `This Privacy Policy explains how ${LEGAL_META.companyName} ("we", "our", "us") collects, stores, processes, protects, and deletes information across ${LEGAL_META.appName}, including the React/Vite web platform, the React Native / Expo mobile application (iOS and Android), the Spring Boot backend APIs, and Microsoft SQL Server 2022 storage.`,
        `By creating an account, logging into a workspace, configuring a cafe branch, or using our POS and subscription modules, you acknowledge the data practices described in this Policy.`,
      ],
    },
    {
      id: 'registration-login',
      title: '2. User Registration and Login Information',
      paragraphs: [
        'When you register or sign in via web or mobile, our authentication system collects and verifies account credentials and session metadata in the cafe_users and login_sessions tables:',
      ],
      bullets: [
        'Full name, business name, chosen username, registered email address, and 10-digit mobile number.',
        'Account role and scope (ADMIN_OWNER, SINGLE_USER, BRANCH_ADMIN, BRANCH_STAFF, MANAGER, CASHIER, USER, or PLATFORM roles).',
        'Passwords hashed using BCrypt (never stored in readable plaintext after migration/creation).',
        'Mandatory consent records (terms_accepted, privacy_accepted, consent timestamp, version, IP address, and client User-Agent stored in legal_consents).',
        'Security telemetry: failed login attempt count, temporary lockout timestamp after repeated failures, last login timestamp, Email OTP 2-Step Verification state (twoFactorEnabled; mandatory for Super Admin and optional per Cafe account), active session JTI tokens, SHA-256 hashed refresh tokens, and OTP reset codes sent to registered email.',
      ],
    },
    {
      id: 'owner-business',
      title: '3. Cafe Owner and Business Information',
      paragraphs: [
        'Business profiles (cafe_businesses and cafe_settings) store operational and statutory details needed for POS billing and SaaS licensing:',
      ],
      bullets: [
        'Business name, trade name, legal entity name, business type (SINGLE or MULTIPLE branches), owner name, contact email, contact phone, street address, city, state, state code, country, PIN code, website, currency, timezone, and language preference (English, Hindi, Marathi).',
        'Optional statutory tax identifiers: GSTIN and GST registration type (Regular or Composition).',
        'Optional merchant settlement details entered by Single User / Admin Owners in Settings: bank name, account holder name, bank account number, IFSC code, bank phone number, and UPI ID (used only for displaying QR/payment settlement info on cafe receipts).',
      ],
    },
    {
      id: 'customer-info',
      title: '4. Customer Information',
      paragraphs: [
        'Ajalkar is a B2B restaurant/cafe billing software. Walk-in and dine-in customers do not create personal user accounts. Where a cafe operator or a self-service QR guest optionally provides guest details during ordering or GST invoicing, the following fields may be stored inside that cafe’s isolated tenant workspace (cafe_orders, cafe_bills, cafe_qr_orders):',
      ],
      bullets: [
        'Optional customer name, optional customer phone number, optional customer GSTIN (for B2B GST invoices), place of supply, table number, and order special instructions/notes.',
        'Cafe businesses act as Data Fiduciaries for their own end-customers; Ajalkar processes those customer records strictly on the cafe tenant’s behalf to print KOTs, issue bills, and generate GST reports.',
      ],
    },
    {
      id: 'staff-branch',
      title: '5. Staff, Branch, and Sub-Branch Information',
      paragraphs: [
        'For multi-branch cafes and team operations, Business Owners/Admins can create outlets (cafe_branches) and branch staff logins (cafe_users, branch_users, business_users, user_roles):',
      ],
      bullets: [
        'Branch name, branch code (e.g., HQ-01, BR-02), branch address, city, state, PIN code, manager name, branch contact email/phone, and operational status (ACTIVE, SUSPENDED, INACTIVE).',
        'Staff full name, username, email, phone, assigned role, branch assignment, and session revocation records (when a branch or staff account is suspended/deactivated, active sessions terminate immediately).',
      ],
    },
    {
      id: 'orders-bills-gst',
      title: '6. Orders, KOT Records, Billing, Invoices, and GST Information',
      paragraphs: [
        'All daily cafe operations entered by the tenant are stored in tenant-scoped tables partitioned by business_id and branch_id:',
      ],
      bullets: [
        'Orders & Kitchen Order Tickets (cafe_orders, cafe_order_items, cafe_kots, cafe_kot_items, cafe_qr_orders): order numbers, order type (DINE_IN, TAKEAWAY), item quantities, modifier/customization JSON, discounts, service charges, round-off, KOT status, and timestamps.',
        'Billing & Invoices (cafe_bills): sequential bill numbers, receipt header/footer configuration, payment status, subtotal, and total payable amount.',
        'GST & Tax Compliance (cafe_hsn_codes, cafe_gst_rates, cafe_bills): HSN codes, tax rates, CGST, SGST, IGST amounts, tax-inclusive flags, and computed GSTR-1, GSTR-2B, and GSTR-3B summaries, plus SaaS subscription tax invoices (platform_invoices).',
      ],
    },
    {
      id: 'payments-subscriptions',
      title: '7. Payment, Transaction, Subscription, and Renewal Information',
      paragraphs: [
        'We distinguish clearly between POS customer payments recorded at the cafe counter and SaaS software subscription payments:',
      ],
      bullets: [
        'POS Customer Settlements (cafe_payments): records payment mode (Cash, UPI/QR, Card/POS, or custom modes), settlement amount, payment reference, and date. Ajalkar does NOT collect, process, or store raw customer debit/credit card numbers, CVVs, or UPI PINs.',
        'SaaS Subscriptions & Trials (subscriptions, subscription_plans, subscription_history): records the 28-Day Free Trial entitlement (one per business/product), selected plan (Monthly, Quarterly, Half-Yearly, Yearly, 3-Year, Lifetime), UTC start/expiry dates, grace-period status, renewal status, and plan change audit trail.',
        'SaaS Gateway Payments & Refunds (platform_payments, payment_webhook_events, refunds): stores Razorpay order ID, Razorpay payment ID, HMAC-SHA256 verified signature status, payment method label returned by Razorpay, GST breakdown, Super Admin approval/rejection status, and refund transaction references. Full card/UPI/bank instruments stay exclusively with Razorpay.',
      ],
    },
    {
      id: 'menu-images',
      title: '8. Menu Items and Uploaded Images',
      paragraphs: [
        'Menu catalogs (cafe_menu_items) store item names, categories, prices, vegetarian indicators, preparation times, HSN codes, tax preferences, customizations, and optional uploaded menu item images alongside your optional cafe brand logo (cafe_settings.logo). Uploaded images are stored in the application database (as base64/data URIs or URLs). On the web app, optional local browser OCR (Tesseract.js) may scan an uploaded menu photo inside your browser to extract text without third-party ad tracking.',
      ],
    },
    {
      id: 'device-permissions',
      title: '9. Device Permissions (Mobile Application Disclosures)',
      paragraphs: [
        'Below is an exact, truthful disclosure of every permission configured or requested by the React Native / Expo mobile application:',
      ],
      bullets: [
        'Photo Library / Media Library (expo-image-picker & expo-media-library): Requested when you upload a Cafe Brand Logo in Settings, select a Menu Item photo in Menu Management, or save generated Table Menu QR PNGs to your device gallery. We only access images you explicitly select or export.',
        'Bluetooth Permissions (BLUETOOTH, BLUETOOTH_ADMIN, BLUETOOTH_CONNECT, BLUETOOTH_SCAN; iOS NSBluetoothAlwaysUsageDescription / NSBluetoothPeripheralUsageDescription): Used strictly to discover, pair, and send ESC/POS print commands to Bluetooth thermal receipt/KOT printers.',
        'Location Permission on Android Only (ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION): Declared in Android configuration strictly because Android OS requires location permission for Bluetooth Classic printer scanning on Android 11 and earlier (and nearby Bluetooth discovery compatibility). We do NOT collect, track, store, or transmit your GPS location or background coordinates.',
        'Local Network Permission (iOS NSLocalNetworkUsageDescription): Used to connect directly to Wi-Fi thermal printers (TCP/IP port 9100) and local/LAN Cafe backend servers configured by the operator.',
        'Storage Access / File Sharing (expo-sharing, expo-print, Storage Access Framework): Used only when you export or share PDF/CSV GST reports, backups, or thermal receipts.',
        'Camera Permission Disclosure: iOS app.json currently declares NSCameraUsageDescription for QR workflows; however, the current application build does not open or capture live camera frames (table QR codes are generated by the app for customers to scan using their own phone camera). No silent camera capture occurs.',
      ],
    },
    {
      id: 'storage-cookies',
      title: '10. Cookies and Local Device Storage',
      paragraphs: [
        'The React/Vite web application does NOT use advertising cookies, cross-site tracking cookies, or third-party analytics pixels. It uses browser localStorage and tab-scoped sessionStorage strictly for functional operations: storing JWT authentication tokens, active business/branch context, remembered login identifier (if checked), UI language preference, local printer settings, offline menu customizations, and temporary expense cache.',
        'The React Native / Expo mobile application uses @react-native-async-storage/async-storage strictly to persist your JWT token, cached workspace profile, configured server IP, payment method toggles, and paired Bluetooth thermal printer metadata.',
      ],
    },
    {
      id: 'third-parties',
      title: '11. Third-Party Integrations & Store Billing Rules',
      paragraphs: [
        'We do NOT sell personal data and do NOT integrate third-party ad networks, Google Analytics, Meta SDKs, or behavioral trackers. External services used strictly for core functionality are:',
      ],
      bullets: [
        'Razorpay (Web SaaS Payments): On the web portal, subscription checkouts and refunds integrate with Razorpay APIs (api.razorpay.com / checkout.razorpay.com) and webhook verification.',
        'Google Play Billing & Apple In-App Purchase Compliance: Subscriptions or digital unlocks purchased directly inside Google Play or Apple App Store distributed mobile apps are subject to Google Play Billing and Apple App Store In-App Purchase rules rather than external Razorpay checkout.',
        'SMTP Email Service (Gmail / Configured SMTP): Used solely for password-reset OTP delivery, subscription invoice/payment notifications, and user-initiated or scheduled daily cafe backup reports.',
        'QR Code Generation API (api.qrserver.com): Used in mobile Plan Upgrade UI only when rendering a UPI payment QR image; table ordering QRs use offline SVG generation.',
      ],
    },
    {
      id: 'storage-security',
      title: '12. Database Storage, Hosting, Encryption and Security',
      paragraphs: [
        'Application records reside in a centralized Microsoft SQL Server 2022 database (cafe_management) managed via Spring Boot APIs. Security measures actually implemented in code include:',
      ],
      bullets: [
        'Password hashing with BCrypt (BCryptPasswordEncoder).',
        'AES-256-GCM authenticated encryption at rest (AesEncryptionService) for platform API credentials (Razorpay Key Secret, Webhook Secret) and encrypted platform settings.',
        'SHA-256 hashing for refresh tokens in login_sessions and HMAC-SHA256 verification for Razorpay payments and webhooks.',
        'Stateless JWT Bearer authentication, role-based access control (RBAC), strict tenant isolation by businessId and branchId, IP-based rate limiting on login/OTP/QR endpoints, HTTP security headers (HSTS, CSP, X-Content-Type-Options, Referrer-Policy), and immutable audit_logs.',
        'Transport Security: HTTPS/TLS applies in cloud/production deployments with TLS termination. When operators run the system on a private local LAN server, transport security depends on the local network configuration.',
      ],
    },
    {
      id: 'retention-deletion',
      title: '13. Data Retention, Account Deletion and Privacy Rights',
      paragraphs: [
        'We retain active account, business, and operational records as long as your workspace remains active, plus statutory financial retention periods:',
      ],
      bullets: [
        'Account Deletion & Anonymization: Users may request immediate account deletion/anonymization from Settings -> Legal & Privacy (Web & Mobile) after password confirmation, or via our public external Account Deletion page (/account-deletion).',
        'What is Deleted / Anonymized: User profile PII (full name, email, phone, username, password credentials, 2FA secrets, active login sessions, RBAC assignments) and, for owner-initiated business deletions, owner contact details, bank/UPI fields, cafe logo, and menu item images are permanently scrubbed/anonymized, and active subscriptions are cancelled.',
        'Legally Retained Financial Records: Under India’s Central Goods and Services Tax (CGST) Act, 2017 (Section 36) and Income Tax rules, issued GST invoices, cafe bills, SaaS platform tax invoices, payment/refund ledgers, and security audit logs cannot be deleted prior to statutory retention periods (6 to 8 years from the relevant assessment/annual return date) and are retained strictly for legal/tax compliance.',
        'DPDP Act 2023 Rights: Subject to Indian law, Data Principals have the right to access summaries of processed personal data, request correction/updating of inaccurate profile details (via Settings), withdraw non-essential consent or delete accounts, and seek grievance redressal.',
      ],
    },
    {
      id: 'children-grievance',
      title: '14. Children’s Privacy and Grievance Contact',
      paragraphs: [
        `${LEGAL_META.appName} is a commercial point-of-sale and business management platform intended exclusively for business operators, cafe owners, and authorized staff aged 18 years or older. We do not knowingly collect personal data from children under 18.`,
        `Grievance Officer (DPDP Act 2023 Compliance): ${LEGAL_META.grievanceOfficer} | Email: ${LEGAL_META.grievanceEmail} | Support Phone: ${LEGAL_META.grievancePhone} | Address: ${LEGAL_META.registeredAddress}. We acknowledge privacy grievances promptly and aim to resolve verified requests within 7 to 15 business days.`,
      ],
    },
  ],
};

export const TERMS_CONDITIONS_DOC: LegalDocument = {
  slug: 'terms-and-conditions',
  title: 'Terms & Conditions',
  subtitle:
    'Binding SaaS & Mobile Application Service Agreement governing use of Ajalkar Cafe Management Software across Web, Android, and iOS platforms under Indian law.',
  badge: `Effective ${LEGAL_META.effectiveDate} • v${LEGAL_META.version}`,
  sections: [
    {
      id: 'intro',
      title: '1. Introduction and Acceptance',
      paragraphs: [
        `These Terms & Conditions ("Terms") govern your access to and use of ${LEGAL_META.appName} ("Platform", "Software"), provided by ${LEGAL_META.companyName} ("Provider"). By checking the registration consent box, clicking "Launch My Workspace Now" / "Complete Registration", or signing into an assigned workspace, you agree to be bound by these Terms, our Privacy Policy, Subscription Policy, Refund Policy, and Cancellation Policy.`,
      ],
    },
    {
      id: 'definitions',
      title: '2. Definitions',
      paragraphs: ['For clarity across this agreement:'],
      bullets: [
        '"Tenant" or "Business": A single-outlet or multi-branch cafe business entity registered in the Software (identified by a unique businessId).',
        '"Business Owner / Admin": The primary account holder (ADMIN_OWNER, SINGLE_USER, OWNER, or ADMIN) authorized to manage outlets, staff, bank settings, and subscriptions.',
        '"Branch User / Staff": Any operator, manager, cashier, or kitchen user provisioned under a Tenant.',
        '"Subscription": A time-bound or lifetime software license (including the 28-Day Free Trial) granting access to Ajalkar Cafe POS modules.',
      ],
    },
    {
      id: 'eligibility',
      title: '3. Eligibility and Account Registration',
      paragraphs: [
        'You must be at least 18 years old and legally authorized to bind the business entity you register. During registration, you must provide accurate business name, username, valid email, 10-digit mobile number, address, city, state, and optional GSTIN, and explicitly accept these Terms and our Privacy Policy.',
      ],
    },
    {
      id: 'account-security',
      title: '4. User Account Security',
      paragraphs: [
        'You are solely responsible for safeguarding login credentials, terminal manager PINs/passwords, and active browser/mobile sessions. Our platform enforces BCrypt password storage, automatic failed-login lockouts, mandatory Email OTP 2-Step Verification for Super Admin logins, and optional Email OTP 2-Step Verification for Cafe accounts, but you must notify us immediately upon suspecting unauthorized access.',
      ],
    },
    {
      id: 'services',
      title: '5. Software Services and Features',
      paragraphs: [
        'Ajalkar provides Cafe Overview Analytics, Interactive Floor Table Layout, Live POS Billing, Kitchen Order Tickets (KOT), Menu & Pricing Management, Customer Self-Service Table QR Ordering, Supplier/Purchase & Expense Ledgers, Payments Settlement Tracking, GST Reporting (GSTR-1/2B/3B/HSN), Thermal Printer integration (Bluetooth/Wi-Fi/USB), Multi-Branch Management, and Automated/Manual Backup Exports.',
      ],
    },
    {
      id: 'owner-staff-resp',
      title: '6 & 7. Cafe Owner and Staff Account Responsibilities',
      paragraphs: [
        'Business Owners control staff creation, role permissions, branch activation/suspension, menu pricing, GST rates, and invoice templates. Staff accounts must be used solely by authorized employees for legitimate cafe operations. Suspending or deactivating a branch or staff account immediately terminates their access and invalidates active login sessions.',
      ],
    },
    {
      id: 'multi-tenant-branch',
      title: '8 & 9. Multi-Tenant Architecture, Data Separation & Branch Management',
      paragraphs: [
        'Each registered business operates within a logically isolated tenant boundary keyed by businessId and branchId in Microsoft SQL Server. Single-branch businesses operate one primary outlet; Multi-branch networks may create multiple outlets under HQ control. Sub-branches inherit the parent Business Owner’s subscription/trial entitlement and cannot independently alter or upgrade the business subscription.',
      ],
    },
    {
      id: 'trial-plans',
      title: '10 & 11. 28-Day Free Trial and Subscription Plans',
      paragraphs: [
        'Every newly registered cafe business receives an automatic 28-Day Free Trial (limit: one free trial per business/product). Paid subscription plans configurable by Platform Super Admin include Monthly, Quarterly, Half-Yearly, Yearly, 3-Year, Lifetime, and Custom Enterprise plans, each subject to displayed user limits, duration, and 18% GST.',
      ],
    },
    {
      id: 'activation-renewal-expiry',
      title: '12, 13 & 14. Subscription Activation, Renewal, and Expiry',
      paragraphs: [
        'Paid subscriptions activate only after backend verification (Razorpay HMAC signature + API verification and Super Admin payment approval, or applicable mobile app store purchase verification). Renewals are manual/user-initiated; we do not silently auto-debit cards without action. Renewing an active paid plan early preserves remaining valid days and extends expiry from the current end date. Upon trial or subscription expiry (after any configured grace period), software operational access is restricted to Subscription & Renewal until renewed.',
      ],
    },
    {
      id: 'payment-razorpay-stores',
      title: '15 & 16. Payment Terms, Razorpay Web Checkout & Mobile App Store Rules',
      paragraphs: [
        'On the Web SaaS Portal, subscription payments are processed in Indian Rupees (INR) via Razorpay (UPI, Google Pay, PhonePe, Cards, NetBanking) with server-side order creation, signature verification, and webhook reconciliation. For distributed Android (Google Play) and iOS (App Store) mobile builds, in-app digital subscription purchases must follow Google Play Billing and Apple In-App Purchase policies where applicable.',
      ],
    },
    {
      id: 'refund-cancellation',
      title: '17 & 18. Refund and Cancellation Policies',
      paragraphs: [
        'Subscriptions may be cancelled by Super Admin or upon verified owner cancellation request. When a pending or active subscription payment processed via Razorpay is rejected or cancelled with refund eligibility, refunds are initiated via the Razorpay Refund API (or documented bank refund) back to the original payment source within 5–7 business days. Please review our dedicated Refund Policy (/refund-policy) and Cancellation Policy (/cancellation-policy) for exact rules.',
      ],
    },
    {
      id: 'billing-gst-disclaimer',
      title: '19. Billing and GST Disclaimer',
      paragraphs: [
        'Ajalkar calculates CGST, SGST, IGST, Composition taxes, and GSTR summaries strictly from the tax rates, HSN codes, GSTIN, and state settings configured by the Cafe Owner. Ajalkar InfoTech does not provide tax, accounting, or legal advice. You remain solely responsible for verifying tax rates, invoice numbering, and statutory GST filings with a qualified Chartered Accountant.',
      ],
    },
    {
      id: 'ownership-ip',
      title: '20 & 21. Customer Data Ownership & Intellectual Property Rights',
      paragraphs: [
        'You retain 100% ownership of all cafe business records, menus, customer bills, and operational data entered into your tenant workspace. All software source code, UI themes, trademarks, database schemas, APIs, and documentation remain the exclusive intellectual property of Ajalkar InfoTech.',
      ],
    },
    {
      id: 'acceptable-use',
      title: '22. Acceptable Use Policy',
      paragraphs: [
        'You agree NOT to: (a) attempt to bypass multi-tenant isolation or access another cafe’s businessId/branchId data; (b) reverse-engineer, scrape, overload, or tamper with JWT tokens, Razorpay webhooks, or rate-limited APIs; (c) issue fraudulent GST invoices; or (d) upload unlawful, infringing, or malicious content in menu images or support tickets.',
      ],
    },
    {
      id: 'third-party-hardware',
      title: '23 & 24. Third-Party Services, Printer & Hardware Compatibility',
      paragraphs: [
        'Payment gateways (Razorpay), SMTP email providers, and mobile app stores operate under their own terms. Thermal receipt and KOT printing relies on standard ESC/POS protocols over Bluetooth Classic, Wi-Fi TCP/IP (port 9100), or OS USB/Print spoolers; compatibility across every third-party printer manufacturer model or OS driver update cannot be unconditionally guaranteed.',
      ],
    },
    {
      id: 'availability-backup',
      title: '25 & 26. Service Availability, Maintenance & Data Backup/Recovery',
      paragraphs: [
        'Platform Super Admin may activate Maintenance Mode for scheduled upgrades or urgent security patching. Cafes may download local CSV/PDF/JSON backups from Settings and trigger daily PDF/Excel backup emails when SMTP is configured. While we maintain structured SQL Server persistence, tenants are strongly encouraged to maintain periodic local exports of critical GST/accounting ledgers.',
      ],
    },
    {
      id: 'suspension-liability',
      title: '27 & 28. Account Suspension, Termination & Limitation of Liability',
      paragraphs: [
        'We may suspend or terminate access for non-payment after trial/plan expiry, security compromise, fraud, or violation of these Terms. To the maximum extent permitted by Indian law, our aggregate liability for any claim arising from the Software shall not exceed the subscription fees actually paid by your Business to us during the preceding twelve (12) months, and we shall not be liable for indirect or consequential loss of business profits.',
      ],
    },
    {
      id: 'changes-law-contact',
      title: '29, 30 & 31. Changes to Terms, Governing Law (India) & Grievance Contact',
      paragraphs: [
        `We may update these Terms periodically with updated effective dates. These Terms are governed by the laws of India, and courts at [Insert Jurisdiction City, e.g., Pune, Maharashtra], India shall have exclusive jurisdiction. Contact & Grievance Officer: ${LEGAL_META.grievanceOfficer}, Email: ${LEGAL_META.grievanceEmail}, Support: ${LEGAL_META.supportEmail} | ${LEGAL_META.grievancePhone}.`,
      ],
    },
  ],
};

export const SUBSCRIPTION_POLICY_DOC: LegalDocument = {
  slug: 'subscription-policy',
  title: 'Subscription Policy',
  subtitle:
    'Transparent SaaS licensing rules covering the 28-Day Free Trial, paid plans, GST, early renewals, grace periods, and store-billing compliance.',
  badge: `Updated ${LEGAL_META.lastUpdated} • v${LEGAL_META.version}`,
  sections: [
    {
      id: 'trial-28',
      title: '1. 28-Day Free Trial Policy',
      paragraphs: [
        'Every new Cafe business receives a 28-Day Free Trial upon registration (limit: one trial per business/product across all branches). Sub-branches share the main business trial without generating separate trials. Paid plans may be purchased at any time before or after trial expiry.',
      ],
    },
    {
      id: 'plans-taxes',
      title: '2. Available Plans, Validity, User Limits & Applicable Taxes (18% GST)',
      paragraphs: [
        'Active Cafe plans configured by Platform Super Admin include Monthly (1 month), Quarterly (3 months), Half-Yearly (6 months), Yearly (12 months), 3-Year (36 months), Lifetime (perpetual), and Custom Enterprise quotes. Prices are displayed with base price + applicable 18% GST (CGST 9% + SGST 9% intra-state, or IGST 18% inter-state based on GSTIN state code) and final payable INR total. Official GST Tax Invoices are issued upon activation.',
      ],
    },
    {
      id: 'renewal-activation',
      title: '3. Renewal, Early Upgrade & Super Admin Verification',
      paragraphs: [
        'Renewals are user-initiated—no automatic background card charges occur. If you renew or upgrade while your existing paid plan is still active, remaining valid days are retained and added to your new validity period. Web payments verified via Razorpay enter verification/Super Admin approval before activating (or automatically update per platform workflow), preventing duplicate charges or duplicate subscriptions.',
      ],
    },
    {
      id: 'expiry-store-rules',
      title: '4. Expiry, Grace Period & Mobile Store Billing Distinction',
      paragraphs: [
        'When a trial or subscription expires (beyond any configured grace period), operational POS/KOT modules lock until a paid plan is activated while Subscription & Billing remains accessible. Web SaaS subscriptions use Razorpay; distributed iOS and Android store apps comply with Apple In-App Purchase and Google Play Billing policies for in-app digital purchases.',
      ],
    },
  ],
};

export const REFUND_POLICY_DOC: LegalDocument = {
  slug: 'refund-policy',
  title: 'Refund Policy',
  subtitle: 'Clear refund eligibility, Razorpay refund processing timelines, and tax-invoice adjustment rules.',
  badge: `Updated ${LEGAL_META.lastUpdated} • v${LEGAL_META.version}`,
  sections: [
    {
      id: 'eligibility',
      title: '1. Refund Eligibility',
      paragraphs: [
        'Because new businesses receive a full-featured 28-Day Free Trial prior to purchase, completed subscription activations are generally non-refundable once service validity has been consumed, EXCEPT in the following cases:',
      ],
      bullets: [
        'Payment Rejected During Approval: If a verified Razorpay payment is rejected by Super Admin during activation review, the full captured amount is automatically queued for refund via Razorpay.',
        'Subscription Cancelled with Refund by Administration: When a Super Admin cancels an active/pending subscription using the Cancel & Refund workflow, eligible captured payments are refunded.',
        'Duplicate / Erroneous Charge: Confirmed duplicate gateway transactions for the same order/renewal are refunded 100% upon verification.',
        'Pro-rata or good-faith refunds within 7 days of initial paid activation for verified unresolved critical platform defects.',
      ],
    },
    {
      id: 'processing-timeline',
      title: '2. Refund Method & Processing Timeline',
      paragraphs: [
        'Approved Razorpay refunds are issued strictly back to the original payment method (UPI, bank account, debit/credit card, or net banking) via the Razorpay Refunds API and recorded in our refunds ledger with a unique reference (REF-...). Depending on your issuing bank or UPI network, funds typically credit within 5–7 business days. Refunds for purchases made via Apple App Store or Google Play Billing are governed by Apple/Google store refund procedures.',
      ],
    },
    {
      id: 'how-to-request',
      title: '3. Requesting a Refund',
      paragraphs: [
        `Raise a Support Ticket from inside your Cafe Workspace (Support & Complaints) or contact ${LEGAL_META.supportEmail} / ${LEGAL_META.grievancePhone} with your Payment Reference (PAY-...), Razorpay Payment ID, registered Business Email, and GST Invoice Number.`,
      ],
    },
  ],
};

export const CANCELLATION_POLICY_DOC: LegalDocument = {
  slug: 'cancellation-policy',
  title: 'Cancellation Policy',
  subtitle: 'How Cafe Business Owners can cancel subscriptions, stop renewals, or terminate branches/accounts.',
  badge: `Updated ${LEGAL_META.lastUpdated} • v${LEGAL_META.version}`,
  sections: [
    {
      id: 'no-silent-autopay',
      title: '1. No Forced Auto-Renewal Lock-In',
      paragraphs: [
        'Ajalkar web SaaS subscriptions are manually renewed when you choose to pay for the next cycle. Simply choosing not to renew before your expiry date prevents further web Razorpay charges once your active validity ends. If you subscribed via Apple App Store or Google Play Store, manage or cancel recurring billing directly inside your Apple ID or Google Play Subscriptions settings at least 24 hours before renewal.',
      ],
    },
    {
      id: 'active-cancellation',
      title: '2. Cancelling an Active or Pending Subscription',
      paragraphs: [
        'You may request mid-term subscription cancellation at any time via Support & Complaints or by emailing our support team. Upon cancellation, your subscription status transitions to CANCELLED, active software access stops, and any eligible refund is processed per our Refund Policy.',
      ],
    },
    {
      id: 'account-closure',
      title: '3. Workspace Closure & Data Export Before Cancellation',
      paragraphs: [
        'Before cancelling a subscription or deleting your account, please export your GST reports (GSTR-1/2B/3B), bills, and CSV/PDF backups from Settings or Reports, as operational access ceases immediately upon cancellation or account anonymization.',
      ],
    },
  ],
};

export const ALL_LEGAL_DOCS: Record<string, LegalDocument> = {
  'privacy-policy': PRIVACY_POLICY_DOC,
  'terms-and-conditions': TERMS_CONDITIONS_DOC,
  'subscription-policy': SUBSCRIPTION_POLICY_DOC,
  'refund-policy': REFUND_POLICY_DOC,
  'cancellation-policy': CANCELLATION_POLICY_DOC,
};
