# Campus Rides - Frontend

This is a React + Vite PWA for a campus ride-sharing application.

## Development

```bash
npm install
npm run dev
```

## Changing the Walking Character Image

The authentication screens feature an animated walking character. A simple placeholder image (`public/characters/walker.png`) is provided.

**To replace the character art with your own:**
1. Create a transparent PNG character facing right (recommended size: ~600x900 pixels).
2. Save your new image in the `public/characters` folder.
3. If you use a different filename (e.g., `my-character.png`), update the `CHARACTER_IMAGE_PATH` constant in `src/config/character.ts` to point to the new path (e.g., `/characters/my-character.png`).

The CSS animations (`walk-in`, `arrive`, `idle`) are built purely in CSS inside `src/index.css`.
