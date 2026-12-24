import { Image, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';

const TRADE_IMAGES: Record<string, number> = {
  bricklayer: require('@/assets/images/trades/bricklayer.png'),
  builder: require('@/assets/images/trades/builder.png'),
  carpenter: require('@/assets/images/trades/carpenter.png'),
  carpetcleaner: require('@/assets/images/trades/carpet-cleaner.jpeg'),
  electrician: require('@/assets/images/trades/electrician.png'),
  flooringfitter: require('@/assets/images/trades/flooring-fitter.png'),
  gardener: require('@/assets/images/trades/gardener.png'),
  handyman: require('@/assets/images/trades/handyman.png'),
  heatingengineer: require('@/assets/images/trades/heating-engineer.png'),
  painterdecorator: require('@/assets/images/trades/painter-decorator.png'),
  painteranddecorator: require('@/assets/images/trades/painter-decorator.png'),
  plumber: require('@/assets/images/trades/plumber.png'),
  upholsterer: require('@/assets/images/trades/upholsterer.png'),
  windowcleaner: require('@/assets/images/trades/window-cleaner.jpeg'),
};

const DEFAULT_TRADE_IMAGE = require('@/assets/images/trades/default.png');

function normalizedTrade(value: string | null | undefined) {
  return (value ?? '')
    .trim()
    .toLocaleLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
}

export function tradeImageSource(trade: string | null | undefined) {
  return TRADE_IMAGES[normalizedTrade(trade)] ?? DEFAULT_TRADE_IMAGE;
}

export function TradeImage({
  trade,
  size = 56,
  style,
}: {
  trade: string | null | undefined;
  size?: number;
  style?: StyleProp<ImageStyle>;
}) {
  return (
    <Image
      source={tradeImageSource(trade)}
      contentFit="cover"
      style={[{ width: size, height: size, borderRadius: size / 2 }, style]}
    />
  );
}
