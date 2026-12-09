export const colors = {
  bg: '#F6F3EC',
  card: '#FFFFFF',
  text: '#1F2A24',
  muted: '#6B7268',
  border: '#E2DDD0',
  primary: '#2F6B3F',
  primaryText: '#FFFFFF',
  danger: '#B3261E',
  cold: '#2D6CDF',
  warm: '#E07A1F',
  hit: '#2E9E4F',
  treasure: '#C8961E',
};

export const feedbackStyle = {
  cold: { color: colors.cold, label: 'Zimno', emoji: '🥶', text: 'To nie tutaj. Szukaj dalej!' },
  warm: { color: colors.warm, label: 'Ciepło', emoji: '🔥', text: 'Jesteś blisko. Rozejrzyj się!' },
  hit: { color: colors.hit, label: 'Trafione!', emoji: '🎯', text: 'Brawo, to jest ten punkt!' },
} as const;
