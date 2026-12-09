import {
  DUNGEON_ITEMS,
  isArmorItem,
  isWeaponItem,
  type DungeonItemId,
} from '../lib/dungeonEngine';

export interface HeroEquipmentAvatarProps {
  heroImage: string;
  alt: string;
  weaponId?: string;
  armorId?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isAttacking?: boolean;
  bob?: boolean;
  showEquipPips?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<HeroEquipmentAvatarProps['size']>, string> = {
  sm: 'h-14 w-14 sm:h-16 sm:w-16',
  md: 'h-16 w-16',
  lg: 'h-32 w-32 sm:h-40 sm:w-40 lg:h-48 lg:w-48',
  xl: 'h-28 w-28 sm:h-32 sm:w-32',
};

/**
 * Composites the base/promoted hero pixel portrait with equipped armor & weapon pixel-art overlays
 * so装備 changes are immediately visible directly on the character across HUD, combat, shop/bag, and vault.
 */
export function HeroEquipmentAvatar({
  heroImage,
  alt,
  weaponId,
  armorId,
  size = 'lg',
  isAttacking = false,
  bob = false,
  showEquipPips = false,
  className = '',
}: HeroEquipmentAvatarProps) {
  const weaponDef =
    weaponId && isWeaponItem(weaponId) ? DUNGEON_ITEMS[weaponId as DungeonItemId] : undefined;
  const armorDef =
    armorId && isArmorItem(armorId) ? DUNGEON_ITEMS[armorId as DungeonItemId] : undefined;

  const accentColor = armorDef?.accentColor ?? weaponDef?.accentColor ?? '#fcd34d';
  const hasAnyEquip = Boolean(weaponDef || armorDef);

  return (
    <div
      className={`pixel-sprite-box relative overflow-hidden border-2 bg-[#090d1a] ${SIZE_CLASSES[size]} ${className}`}
      style={{
        borderColor: accentColor,
        boxShadow: hasAnyEquip
          ? `0 0 0 1px rgba(0,0,0,0.9), inset 0 0 16px ${accentColor}38`
          : undefined,
      }}
    >
      {/* Subtle elemental backdrop tint when gear is equipped */}
      {hasAnyEquip && (
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            background: `radial-gradient(circle at 50% 60%, ${accentColor}, transparent 72%)`,
          }}
        />
      )}

      {/* Layer 1: Base / Promoted / Awakened Hero Sprite */}
      <img
        src={heroImage}
        alt={alt}
        className={`pixel-art relative z-10 h-full w-full object-cover ${
          bob ? 'animate-pixel-bob' : ''
        }`}
      />

      {/* Layer 2: Equipped Armor Pixel Overlay (pauldrons, cape flanks, belt crest, shield/halo) */}
      {armorDef?.overlayImage && (
        <img
          src={armorDef.overlayImage}
          alt=""
          className={`pixel-art pointer-events-none absolute inset-0 z-20 h-full w-full object-contain ${
            bob ? 'animate-pixel-bob' : ''
          }`}
        />
      )}

      {/* Layer 3: Equipped Weapon Pixel Overlay (wielded along right attack flank) */}
      {weaponDef?.overlayImage && (
        <img
          src={weaponDef.overlayImage}
          alt=""
          className={`pixel-art pointer-events-none absolute inset-0 z-30 h-full w-full object-contain ${
            isAttacking
              ? 'animate-pixel-weapon-swing'
              : bob
                ? 'animate-pixel-weapon-idle'
                : ''
          }`}
        />
      )}

      {/* Compact pixel corner equipment pips */}
      {showEquipPips && armorDef && (
        <div
          title={`방어구: ${armorDef.name}`}
          className="pointer-events-none absolute bottom-1 left-1 z-40 border border-black bg-slate-950/90 p-0.5"
        >
          <img
            src={armorDef.image}
            alt={armorDef.name}
            className="pixel-art h-4 w-4 object-contain sm:h-5 sm:w-5"
          />
        </div>
      )}
      {showEquipPips && weaponDef && (
        <div
          title={`무기: ${weaponDef.name}`}
          className="pointer-events-none absolute right-1 bottom-1 z-40 border border-black bg-slate-950/90 p-0.5"
        >
          <img
            src={weaponDef.image}
            alt={weaponDef.name}
            className="pixel-art h-4 w-4 object-contain sm:h-5 sm:w-5"
          />
        </div>
      )}
    </div>
  );
}
