import React from 'react';
import { Badge } from './Badge';

/** Spinning 3D badge is web-only (three.js). Phones show the shaded 2D badge. */
export function Badge3D(props: {
  badge?: unknown; primary?: string; secondary?: string; size?: number; logoUrl?: string | null;
}) {
  return <Badge {...props} />;
}
