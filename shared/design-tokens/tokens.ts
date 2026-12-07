import tokensJson from './tokens.json';

export const designTokens = tokensJson;

export const colors = designTokens.colors;
export const radius = designTokens.radius;
export const spacing = designTokens.spacing;
export const typography = designTokens.typography;

export type DesignTokens = typeof designTokens;
