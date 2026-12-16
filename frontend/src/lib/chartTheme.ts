import { ResolvedTheme } from '@/context/CommandContext';

export function getChartPalette(theme: ResolvedTheme) {
  const isLight = theme === 'white';
  return {
    primaryStroke: isLight ? '#0a0a0a' : '#ffffff',
    secondaryStroke: isLight ? '#525252' : '#a0a0a0',
    mutedStroke: isLight ? '#737373' : '#707070',
    barMuted: isLight ? '#d4d4d4' : '#303030',
    barMid: isLight ? '#525252' : '#a0a0a0',
    grid: isLight ? '#e5e5e5' : '#262626',
    axis: isLight ? '#525252' : '#707070',
    tooltipStyle: {
      backgroundColor: isLight ? '#ffffff' : '#111111',
      borderColor: isLight ? '#dfdfdf' : '#303030',
      fontSize: '12px',
      color: isLight ? '#0a0a0a' : '#ffffff',
    },
  };
}
