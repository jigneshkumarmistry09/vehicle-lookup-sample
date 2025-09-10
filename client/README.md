# Vehicle Lookup — Client (React + Vite) V0.4.4 (Tailwind + Dark/Light)

## Dev
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
```

### Change brand color
In `tailwind.config.js`, swap:
```js
import colors from 'tailwindcss/colors'
export default {
  // ...
  theme: {
    extend: {
      colors: {
        brand: colors.indigo   // ← change to colors.sky, colors.violet, colors.emerald, etc.
      }
    }
  }
}
```
Then restart the dev server (or rebuild).
