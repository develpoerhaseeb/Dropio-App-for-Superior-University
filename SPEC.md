# Campus Ride-Sharing PWA Specification

## Concept
A mobile-first web app (PWA) designed for university students to share rides. Students have a single unified account with no role toggles: a student's role is determined dynamically by the action they take—either searching/requesting a seat or offering a ride with spare seats. The app supports university students using campus email verification for low-cost, fuel-share style transportation.

## Tech Stack
- Frontend: React + Vite
- Language: TypeScript (Strict mode)
- Styling: Tailwind CSS
- Routing: React Router
- PWA: vite-plugin-pwa
- Future Backend: Python FastAPI (Currently mocked)

## Data Models
- **University**: Identifies the institution (id, name, location, domain).
- **User**: The student account (id, name, email, universityId, avatarUrl, rating). There are no hard-coded roles; users can offer rides, book seats, or both.
- **Place**: Represents landmarks, transit hubs, and university campus gates with geographic coordinates (lat, lng, area, isCampusGate).
- **Ride**: A proposed journey posted by a driver (id, driverId, origin, destination, departureTime, seatsTotal, seatsAvailable, price in PKR, status, stops with lat/lng).
- **RideRequest**: A request from a passenger to join a ride (id, rideId, passengerId, status, requestedAt, pickupStopId).
- **Review**: Post-ride feedback (id, reviewerId, revieweeId, rideId, rating, comment).

## Architecture Rules
- All data fetching/mutations must go through the `src/api` abstraction layer.
- Components must NEVER import from `src/mock` directly.
- The UI is mobile-first, utilizing a single unified bottom navigation bar (Home, Offer, Rides, Profile).
- The Home screen features a mobile-first map area and an interactive bottom sheet for searching, offering, and viewing rides.
- Search and route matching use the Haversine spatial matching algorithm (`src/services/matching.ts`) with sequential stop ordering and proximity threshold (`MATCH_RADIUS_KM = 2.0`).
- Designed for university students sharing rides and campus travel expenses.
