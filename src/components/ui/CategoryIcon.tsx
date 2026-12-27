import React from 'react';
import {
  LayoutGrid,
  Croissant,
  Milk,
  Apple,
  Beef,
  Wheat,
  Candy,
  Cookie,
  CupSoda,
  SprayCan,
  Armchair,
  Plug,
  Puzzle,
  Snowflake,
  Droplets,
  PawPrint,
  Tag,
} from 'lucide-react';

interface CategoryIconProps {
  categoryId: string;
  className?: string;
}

export function CategoryIcon({ categoryId, className = 'h-3.5 w-3.5' }: CategoryIconProps) {
  const props = { className, strokeWidth: 1.75 };
  switch (categoryId) {
    case 'all':
      return <LayoutGrid {...props} />;
    case 'toys':
      return <Puzzle {...props} />;
    case 'bakery':
      return <Croissant {...props} />;
    case 'dairy':
      return <Milk {...props} />;
    case 'produce':
      return <Apple {...props} />;
    case 'meat':
      return <Beef {...props} />;
    case 'frozen':
      return <Snowflake {...props} />;
    case 'pantry':
      return <Wheat {...props} />;
    case 'sweets':
      return <Candy {...props} />;
    case 'snacks':
      return <Cookie {...props} />;
    case 'drinks':
      return <CupSoda {...props} />;
    case 'household':
      return <SprayCan {...props} />;
    case 'personal':
      return <Droplets {...props} />;
    case 'pets':
      return <PawPrint {...props} />;
    case 'home':
      return <Armchair {...props} />;
    case 'electronics':
      return <Plug {...props} />;
    default:
      return <Tag {...props} />;
  }
}
