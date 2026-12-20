import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        games: 'games.html',
        squishDodge: 'squish-dodge.html',
        tetroBeat: 'tetro-beat.html',
        faq: 'faq.html',
        devlog: 'devlog.html',
        about: 'about.html',
        contact: 'contact.html',
        privacy: 'privacy.html',
        terms: 'terms.html',
        notFound: '404.html',
      },
    },
  },
});
