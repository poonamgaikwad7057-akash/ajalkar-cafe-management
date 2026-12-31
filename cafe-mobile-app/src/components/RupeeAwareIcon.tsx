import React from 'react';
import { Feather, MaterialIcons } from '@expo/vector-icons';

export type CafeIconName = keyof typeof Feather.glyphMap | 'currency-rupee';

export const RupeeAwareIcon: React.FC<{
  name: CafeIconName;
  size?: number;
  color?: string;
}> = ({ name, size = 16, color = '#000000' }) => {
  if (name === 'currency-rupee') {
    return <MaterialIcons name="currency-rupee" size={size} color={color} />;
  }
  return <Feather name={name as keyof typeof Feather.glyphMap} size={size} color={color} />;
};
