/**
 * KOUSSOUF (كُسوف) — Public Visual, PBR Texture & Video Asset Manifest
 * Owned by @art-forge. All paths resolve under /public/koussouf/.
 */

export const KOUSSOUF_ASSETS = {
  art: {
    titleKeyart: '/koussouf/art/title-keyart.webp',
    tariqJinnBlade: '/koussouf/art/tariq-jinn-blade.webp',
    oathRih: '/koussouf/art/oath-rih.webp',
    oathNhas: '/koussouf/art/oath-nhas.webp',
    oathKoussouf: '/koussouf/art/oath-koussouf.webp',
  },
  textures: {
    obsidianStone: '/koussouf/textures/obsidian-stone.webp',
    zellijDark: '/koussouf/textures/zellij-dark.webp',
    gildedBrass: '/koussouf/textures/gilded-brass.webp',
  },
  oathIcons: {
    rih: '/koussouf/art/oath-rih.webp',
    nhas: '/koussouf/art/oath-nhas.webp',
    koussouf: '/koussouf/art/oath-koussouf.webp',
  },
  video: {
    introCinematic: '/koussouf/video/intro-cinematic.mp4',
  },
} as const;

export type KoussoufArtKey = keyof typeof KOUSSOUF_ASSETS.art;
export type KoussoufTextureKey = keyof typeof KOUSSOUF_ASSETS.textures;
export type KoussoufOathIconKey = keyof typeof KOUSSOUF_ASSETS.oathIcons;
export type KoussoufVideoKey = keyof typeof KOUSSOUF_ASSETS.video;

export const KOUSSOUF_ASSET_LIST: readonly string[] = [
  KOUSSOUF_ASSETS.art.titleKeyart,
  KOUSSOUF_ASSETS.art.tariqJinnBlade,
  KOUSSOUF_ASSETS.art.oathRih,
  KOUSSOUF_ASSETS.art.oathNhas,
  KOUSSOUF_ASSETS.art.oathKoussouf,
  KOUSSOUF_ASSETS.textures.obsidianStone,
  KOUSSOUF_ASSETS.textures.zellijDark,
  KOUSSOUF_ASSETS.textures.gildedBrass,
  KOUSSOUF_ASSETS.video.introCinematic,
];
