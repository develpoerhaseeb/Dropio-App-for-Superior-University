# Campus Ride-Sharing PWA Specification

## Concept
A mobile-first web app (PWA) designed for university students to share rides. Students can act as both "riders" (drivers) and "passengers." The app supports multiple universities, using university emails for signup and verification. The primary goal is low-cost, fuel-share style transportation.

## Tech Stack
- Frontend: React + Vite
- Language: TypeScript (Strict mode)
- Styling: Tailwind CSS
- Routing: React Router
- PWA: vite-plugin-pwa
- Future Backend: Python FastAPI (Currently mocked)

## Data Models
- **University**: Identifies the institution (id, name, location, domain).
- **User**: The student account, which can act as a driver or passenger (id, name, email, universityId, avatarUrl, rating).
- **Ride**: A proposed journey posted by a driver (id, driverId, origin, destination, departureTime, seatsTotal, seatsAvailable, price, status).
- **RideRequest**: A request from a passenger to join a ride (id, rideId, passengerId, status, requestedAt).
- **Review**: Post-ride feedback (id, reviewerId, revieweeId, rideId, rating, comment).

## Architecture Rules
- All data fetching/mutations must go through the `src/api` abstraction layer.
- Components must NEVER import from `src/mock` directly.
- The UI is mobile-first, utilizing a bottom navigation bar.
