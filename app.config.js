// Rozszerza app.json. PODCHODY_BASE_URL ustawia podścieżkę dla hostingu web
// (np. /geo-guess na GitHub Pages). Lokalnie zostaje pusta.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.PODCHODY_BASE_URL ? { baseUrl: process.env.PODCHODY_BASE_URL } : {}),
  },
});
