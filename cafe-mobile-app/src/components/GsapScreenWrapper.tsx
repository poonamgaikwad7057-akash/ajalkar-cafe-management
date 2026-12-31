import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleProp,
  ViewStyle,
  StyleSheet,
  TouchableOpacity,
  TouchableOpacityProps,
  Platform,
} from 'react-native';
import { gsap } from 'gsap';
import { useIsFocused } from '@react-navigation/native';

// ============================================================================
// 1. GsapScreenWrapper
// Smooth screen-level entrance with subtle vertical drift, scale settle, and opacity
// ============================================================================
interface GsapScreenWrapperProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  delay?: number;
  duration?: number;
  ease?: string;
  slideDistance?: number;
}

export const GsapScreenWrapper: React.FC<GsapScreenWrapperProps> = ({
  children,
  style,
}) => {
  return (
    <Animated.View style={[styles.wrapper, style]}>
      {children}
    </Animated.View>
  );
};

// ============================================================================
// 2. GsapAnimatedItem
// Staggered index-based item entrance for lists, cards, and KPI grids
// ============================================================================
interface GsapAnimatedItemProps {
  children: React.ReactNode;
  index?: number;
  delay?: number;
  duration?: number;
  ease?: string;
  style?: StyleProp<ViewStyle>;
}

export const GsapAnimatedItem: React.FC<GsapAnimatedItemProps> = ({
  children,
  style,
}) => {
  return (
    <Animated.View style={style}>
      {children}
    </Animated.View>
  );
};

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

// ============================================================================
// 3. GsapPressable (Micro-Interaction Tactile Button / Card)
// Ultra-snappy spring micro-bounce on press down and release
// Direct AnimatedTouchable preserves 100% natural layout (flexDirection: row, gap, etc.)
// ============================================================================
interface GsapPressableProps extends TouchableOpacityProps {
  scaleDown?: number;
  springBack?: number;
  children: React.ReactNode;
}

export const GsapPressable: React.FC<GsapPressableProps> = ({
  children,
  style,
  scaleDown = 0.958,
  springBack = 2.6,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  activeOpacity = 0.88,
  ...rest
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = (e: any) => {
    if (disabled) return;
    Animated.timing(scaleAnim, {
      toValue: scaleDown,
      duration: 50,
      useNativeDriver: true,
    }).start();
    onPressIn?.(e);
  };

  const handlePressOut = (e: any) => {
    if (disabled) return;
    Animated.timing(scaleAnim, {
      toValue: 1,
      duration: 80,
      useNativeDriver: true,
    }).start();
    onPressOut?.(e);
  };

  return (
    <AnimatedTouchable
      activeOpacity={activeOpacity}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      style={[{ transform: [{ scale: scaleAnim }] }, style]}
      {...rest}
    >
      {children}
    </AnimatedTouchable>
  );
};

// ============================================================================
// 4. GsapPop (Micro-Pop on state change like quantity, badge counts, switches)
// ============================================================================
interface GsapPopProps {
  triggerKey: any;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleMax?: number;
}

export const GsapPop: React.FC<GsapPopProps> = ({
  triggerKey,
  children,
  style,
  scaleMax = 1.22,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    scaleAnim.setValue(scaleMax);
    Animated.timing(scaleAnim, {
      toValue: 1,
      duration: 110,
      useNativeDriver: true,
    }).start();
  }, [triggerKey]);

  return (
    <Animated.View style={[style, { transform: [{ scale: scaleAnim }] }]}>
      {children}
    </Animated.View>
  );
};

// ============================================================================
// 5. GsapPulse (Gentle looping micro-pulse for live/active states)
// e.g. Table OCCUPIED, Kitchen Ticket COOKING, Active Bills
// ============================================================================
interface GsapPulseProps {
  children: React.ReactNode;
  active?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const GsapPulse: React.FC<GsapPulseProps> = ({
  children,
  style,
}) => {
  return <Animated.View style={style}>{children}</Animated.View>;
};

// ============================================================================
// 6. GsapModalContent (Micro-Spring Entrance for Bottom Sheets & Modals)
// ============================================================================
interface GsapModalContentProps {
  children: React.ReactNode;
  visible?: boolean;
  style?: StyleProp<ViewStyle>;
  slideFrom?: number;
}

export const GsapModalContent: React.FC<GsapModalContentProps> = ({
  children,
  visible = true,
  style,
  slideFrom = 100,
}) => {
  const translateYAnim = useRef(new Animated.Value(slideFrom)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    translateYAnim.setValue(slideFrom);
    opacityAnim.setValue(0);

    Animated.parallel([
      Animated.timing(translateYAnim, {
        toValue: 0,
        duration: 110,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 110,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, slideFrom]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: opacityAnim,
          transform: [{ translateY: translateYAnim }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
});
