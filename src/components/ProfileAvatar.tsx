/**
 * Round profile picture for lists and bubbles: the runner's photo (uploaded, or from their Google
 * account) when they have one, otherwise a 3D headshot of their character (web), or the 2D
 * character's head on phones.
 */
import React, { useMemo, useState } from 'react';
import { Image, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Layers } from '../avatar/catalog';
import { colors } from '../lib/theme';
import { Avatar } from './Avatar';
import { renderHeadshot, useModelReady } from './Stage3D';

export function ProfileAvatar({ photoUrl, layers, kit, kitTrim, fitness = 0, size = 40, style }: {
  photoUrl?: string | null; layers?: Layers | null; kit?: string; kitTrim?: string; fitness?: number; size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [broken, setBroken] = useState(false);
  const modelReady = useModelReady(); // redraw the headshot with the 3D model once it has loaded
  const shot = useMemo(
    () => (photoUrl && !broken ? null : renderHeadshot({ layers, kit, kitTrim, fitness }, Math.max(96, Math.round(size * 3)))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [photoUrl, broken, layers, kit, kitTrim, fitness, size, modelReady],
  );
  const ring: ViewStyle = {
    width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#2A2140',
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
  };
  if (photoUrl && !broken) {
    return (
      <View style={[ring, style]} accessibilityLabel="Profile photo">
        <Image source={{ uri: photoUrl }} style={{ width: size, height: size }} onError={() => setBroken(true)} />
      </View>
    );
  }
  if (shot) {
    return (
      <View style={[ring, style]} accessibilityLabel="Runner headshot">
        <Image source={{ uri: shot }} style={{ width: size, height: size }} />
      </View>
    );
  }
  // phones: crop the 2D character to its head
  return (
    <View style={[ring, style]} accessibilityLabel="Runner headshot">
      <View style={{ marginTop: size * 0.06 }}>
        <Avatar layers={layers} size={size * 1.25} kit={kit} kitTrim={kitTrim} fitness={fitness} />
      </View>
    </View>
  );
}
