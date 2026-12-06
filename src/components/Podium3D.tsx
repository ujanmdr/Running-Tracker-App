import React from 'react';
import { PodiumBlocks2D, type BlocksProps } from './PodiumBlocks2D';

/** The 3D podium is web-only (three.js). Phones draw the blocks in SVG. */
export function Podium3D(props: BlocksProps) {
  return <PodiumBlocks2D {...props} />;
}
