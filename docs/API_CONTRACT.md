# Campus Rides — API Contract & System Architecture

This document specifies the complete interface contract between the Campus Rides frontend and backend, covering all API endpoints, data models, business rules, and external service integrations derived from the production frontend implementation.

---

## 1. API Endpoints & Client Interface

All frontend API calls are abstracted through the `ApiClient` interface. In HTTP mode, requests target `${VITE_API_URL}` with JSON payloads and carry a JWT in the `Authorization: Bearer <token>` header for authenticated requests. Error responses follow a standard envelope: `{ "code": string, "message": string }`.

### 1.1 Authentication & User Management

#### `getCurrentUser(): Promise<User | null>`
- **HTTP**: `GET /api/v1/auth/me`
- **Authentication**: Optional (returns `null` if unauthenticated or token expired)
- **Inputs**: None
- **Output**: `User | null`
- **Error Cases**:
  - `401 Unauthorized` -> returns `null`
  - `500 Internal Server Error` -> throws `{ code: 'SERVER_ERROR', message: 'Unable to retrieve current user session' }`

#### `getUserById(id: string): Promise<User | undefined>`
- **HTTP**: `GET /api/v1/users/:id`
- **Authentication**: None
- **Inputs**:
  - `id: string` (User identifier)
- **Output**: `User | undefined`
- **Error Cases**:
  - `404 Not Found` -> returns `undefined`
  - `500 Internal Server Error` -> throws `{ code: 'SERVER_ERROR', message: 'Failed to fetch user profile' }`

#### `sendEmailOtp(email: string): Promise<boolean>`
- **HTTP**: `POST /api/v1/auth/otp/send`
- **Authentication**: None
- **Inputs**:
  - `email: string` (Academic email address)
- **Output**: `boolean` (`true` on success)
- **Error Cases**:
  - `400 Bad Request` -> `{ code: 'INVALID_EMAIL', message: 'Email must be a valid academic address' }`
  - `429 Too Many Requests` -> `{ code: 'RATE_LIMITED', message: 'Please wait before requesting another OTP' }`

#### `verifyEmailOtp(email: string, code: string): Promise<boolean>`
- **HTTP**: `POST /api/v1/auth/otp/verify`
- **Authentication**: None
- **Inputs**:
  - `email: string`
  - `code: string` (4-digit numeric code; dev bypass accepts `1234` or `123456`)
- **Output**: `boolean` (`true` on success)
- **Error Cases**:
  - `400 Bad Request` -> `{ code: 'INVALID_OTP', message: 'Invalid OTP code' }`
  - `403 Forbidden` -> `{ code: 'OTP_LOCKED', message: 'Too many incorrect attempts. Account locked for 30 seconds' }`
  - `410 Gone` -> `{ code: 'OTP_EXPIRED', message: 'OTP has expired. Please request a new code' }`

#### `resendEmailOtp(email: string): Promise<boolean>`
- **HTTP**: `POST /api/v1/auth/otp/resend`
- **Authentication**: None
- **Inputs**:
  - `email: string`
- **Output**: `boolean` (`true` on success)
- **Error Cases**:
  - `429 Too Many Requests` -> `{ code: 'COOLDOWN_ACTIVE', message: 'Please wait 40 seconds between resend requests' }`

---

### 1.2 Places & Autocomplete

#### `searchPlaces(query: string): Promise<Place[]>`
- **HTTP**: `GET /api/v1/places/search?q={encodeURIComponent(query)}`
- **Authentication**: None
- **Inputs**:
  - `query: string` (Search term)
- **Output**: `Place[]` (Up to 6 results)
- **Error Cases**:
  - Empty or whitespace query -> returns `[]` immediately without network call
  - Offline navigator -> returns `[]`
  - Upstream provider failure -> returns `[]` gracefully

#### `getPlaceById(id: string): Promise<Place | undefined>`
- **HTTP**: `GET /api/v1/places/:id`
- **Authentication**: None
- **Inputs**:
  - `id: string`
- **Output**: `Place | undefined`
- **Error Cases**:
  - `404 Not Found` -> returns `undefined`

#### `getRecentPlaces(): Promise<Place[]>`
- **HTTP**: `GET /api/v1/places/recent`
- **Authentication**: Optional (falls back to local client cache if unauthenticated)
- **Inputs**: None
- **Output**: `Place[]` (Maximum 5 most recently selected places)
- **Error Cases**:
  - Server failure -> falls back to empty array `[]`

#### `saveRecentPlace(place: Place): Promise<void>`
- **HTTP**: `POST /api/v1/places/recent`
- **Authentication**: Optional
- **Inputs**:
  - `place: Place`
- **Output**: `void`
- **Error Cases**:
  - `400 Bad Request` -> `{ code: 'INVALID_PLACE', message: 'Place object is missing mandatory coordinates or name' }`

#### `clearRecentPlaces(): Promise<void>`
- **HTTP**: `DELETE /api/v1/places/recent`
- **Authentication**: Optional
- **Inputs**: None
- **Output**: `void`
- **Error Cases**: None

---

### 1.3 Rides

#### `getRides(): Promise<Ride[]>`
- **HTTP**: `GET /api/v1/rides`
- **Authentication**: None
- **Inputs**: None
- **Output**: `Ride[]` (Rides with status `'active'` or `'scheduled'`)
- **Error Cases**:
  - `500 Internal Server Error` -> throws `{ code: 'FETCH_RIDES_FAILED', message: 'Could not fetch rides' }`

#### `getAvailableRides(): Promise<Ride[]>`
- **HTTP**: `GET /api/v1/rides/available`
- **Authentication**: None
- **Inputs**: None
- **Output**: `Ride[]` (Rides where `seatsAvailable > 0` and status is `'active'` or `'scheduled'`)
- **Error Cases**:
  - `500 Internal Server Error` -> throws `{ code: 'FETCH_RIDES_FAILED', message: 'Could not fetch available rides' }`

#### `searchRides(params: SearchRidesParams): Promise<MatchedRide[]>`
- **HTTP**: `POST /api/v1/rides/search`
- **Authentication**: Optional (used to filter out user's own rides and apply `sameUniversityOnly` matching)
- **Inputs**:
  ```ts
  interface SearchRidesParams {
    fromId?: string;
    toId?: string;
    fromPlace?: Place;
    toPlace?: Place;
    when?: string; // 'all' | 'today' | 'tomorrow' | 'soon'
    sort?: string; // 'best' | 'cheapest' | 'earliest' | 'closest'
    query?: string;
    currentUserId?: string;
    currentUserUniversityDomain?: string;
  }
  ```
- **Output**: `MatchedRide[]`
- **Error Cases**:
  - `400 Bad Request` -> `{ code: 'INVALID_SEARCH_PARAMS', message: 'Invalid search parameters' }`

#### `getMyOfferedRides(userId: string): Promise<Ride[]>`
- **HTTP**: `GET /api/v1/users/:userId/rides/offered`
- **Authentication**: Required (`userId` must match token subject)
- **Inputs**:
  - `userId: string`
- **Output**: `Ride[]`
- **Error Cases**:
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`
  - `403 Forbidden` -> `{ code: 'FORBIDDEN', message: 'Cannot access another driver\'s rides' }`

#### `getMyJoinedRides(userId: string): Promise<JoinedRide[]>`
- **HTTP**: `GET /api/v1/users/:userId/rides/joined`
- **Authentication**: Required (`userId` must match token subject)
- **Inputs**:
  - `userId: string`
- **Output**: `JoinedRide[]` (Array of rides with request status, driver name, requestId, and seatsRequested)
- **Error Cases**:
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`

#### `getRideById(id: string): Promise<Ride | undefined>`
- **HTTP**: `GET /api/v1/rides/:id`
- **Authentication**: None
- **Inputs**:
  - `id: string`
- **Output**: `Ride | undefined`
- **Error Cases**:
  - `404 Not Found` -> returns `undefined`

#### `getRequestsForRide(rideId: string): Promise<RideRequest[]>`
- **HTTP**: `GET /api/v1/rides/:rideId/requests`
- **Authentication**: Required (Ride owner/driver only)
- **Inputs**:
  - `rideId: string`
- **Output**: `RideRequest[]`
- **Error Cases**:
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`
  - `403 Forbidden` -> `{ code: 'NOT_RIDE_OWNER', message: 'Only ride owner can view incoming requests' }`
  - `404 Not Found` -> `{ code: 'RIDE_NOT_FOUND', message: 'Ride not found' }`

#### `createRide(rideData: Partial<Ride>): Promise<Ride>`
- **HTTP**: `POST /api/v1/rides`
- **Authentication**: Required
- **Inputs**: `Partial<Ride>` (origin, destination, departureTime, vehicle, preferences, routePolyline, price, seatsTotal)
- **Output**: `Ride`
- **Error Cases**:
  - `400 Bad Request` -> `{ code: 'VALIDATION_ERROR', message: 'Missing required route or vehicle details' }`
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Must be logged in to offer a ride' }`

#### `cancelRide(rideId: string): Promise<boolean>`
- **HTTP**: `POST /api/v1/rides/:rideId/cancel`
- **Authentication**: Required (Ride owner only)
- **Inputs**:
  - `rideId: string`
- **Output**: `boolean`
- **Error Cases**:
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`
  - `403 Forbidden` -> `{ code: 'NOT_RIDE_OWNER', message: 'Only ride owner can cancel this ride' }`
  - `404 Not Found` -> `{ code: 'RIDE_NOT_FOUND', message: 'Ride not found' }`

---

### 1.4 Ride Requests

#### `getIncomingRequests(driverId: string): Promise<IncomingRequest[]>`
- **HTTP**: `GET /api/v1/users/:driverId/requests/incoming`
- **Authentication**: Required (Driver only)
- **Inputs**:
  - `driverId: string`
- **Output**: `IncomingRequest[]` (`RideRequest & { passenger: User; ride: Ride }`)
- **Error Cases**:
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`

#### `getMyRequests(passengerId: string): Promise<MyRequest[]>`
- **HTTP**: `GET /api/v1/users/:passengerId/requests/outgoing`
- **Authentication**: Required (Passenger only)
- **Inputs**:
  - `passengerId: string`
- **Output**: `MyRequest[]` (`RideRequest & { ride: Ride; driver: User }`)
- **Error Cases**:
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`

#### `requestRide(rideId: string, optionsOrPassengerId: RequestRideOptions | string, pickupPlaceId?: string): Promise<RideRequest>`
- **HTTP**: `POST /api/v1/rides/:rideId/requests`
- **Authentication**: Required
- **Inputs**:
  - `rideId: string`
  - `optionsOrPassengerId`: string or `{ pickup?: { name: string; lat?: number; lng?: number } | string; seats?: number; passengerId?: string }`
  - `pickupPlaceId?: string`
- **Output**: `RideRequest`
- **Error Cases**:
  - `400 Bad Request` -> `{ code: 'OWN_RIDE', message: 'You cannot request a seat on your own ride.' }`
  - `400 Bad Request` -> `{ code: 'ALREADY_REQUESTED', message: 'You have already requested this ride.' }`
  - `400 Bad Request` -> `{ code: 'NO_SEATS', message: 'Not enough seats available.' }`
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'You must be logged in to request a seat.' }`
  - `404 Not Found` -> `{ code: 'RIDE_NOT_FOUND', message: 'Ride not found' }`

#### `acceptRequest(requestId: string, currentUserId?: string): Promise<RideRequest>`
- **HTTP**: `POST /api/v1/requests/:requestId/accept`
- **Authentication**: Required (Ride owner only)
- **Inputs**:
  - `requestId: string`
  - `currentUserId?: string`
- **Output**: `RideRequest` (status: `'accepted'`)
- **Error Cases**:
  - `400 Bad Request` -> `{ code: 'NO_SEATS', message: 'Not enough seats left on this ride.' }`
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`
  - `403 Forbidden` -> `{ code: 'NOT_RIDE_OWNER', message: 'Only the ride owner can accept requests.' }`
  - `404 Not Found` -> `{ code: 'REQUEST_NOT_FOUND', message: 'Request not found' }`

#### `rejectRequest(requestId: string): Promise<RideRequest>`
- **HTTP**: `POST /api/v1/requests/:requestId/reject`
- **Authentication**: Required (Ride owner only)
- **Inputs**:
  - `requestId: string`
- **Output**: `RideRequest` (status: `'rejected'`)
- **Error Cases**:
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`
  - `403 Forbidden` -> `{ code: 'NOT_RIDE_OWNER', message: 'Only the ride owner can reject requests.' }`
  - `404 Not Found` -> `{ code: 'REQUEST_NOT_FOUND', message: 'Request not found' }`

#### `cancelRequest(requestId: string): Promise<RideRequest>`
- **HTTP**: `POST /api/v1/requests/:requestId/cancel`
- **Authentication**: Required (Request owner only)
- **Inputs**:
  - `requestId: string`
- **Output**: `RideRequest` (status: `'cancelled'`)
- **Error Cases**:
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`
  - `403 Forbidden` -> `{ code: 'NOT_REQUEST_OWNER', message: 'Cannot cancel another user\'s request' }`
  - `404 Not Found` -> `{ code: 'REQUEST_NOT_FOUND', message: 'Request not found' }`

---

### 1.5 Reviews, Alerts & Availability

#### `getReviewsForUser(userId: string): Promise<Review[]>`
- **HTTP**: `GET /api/v1/users/:userId/reviews`
- **Authentication**: None
- **Inputs**:
  - `userId: string`
- **Output**: `Review[]`
- **Error Cases**:
  - `500 Internal Server Error` -> returns `[]`

#### `checkAvailability(params: CheckAvailabilityParams): Promise<MatchedRide[]>`
- **HTTP**: `POST /api/v1/rides/check-availability`
- **Authentication**: Optional
- **Inputs**:
  ```ts
  interface CheckAvailabilityParams {
    fromPlaceId?: string;
    toPlaceId?: string;
    fromPlace?: Place;
    toPlace?: Place;
    when?: string;
    seats?: number;
    currentUserId?: string;
    currentUserUniversityDomain?: string;
  }
  ```
- **Output**: `MatchedRide[]` (Rides matching route where `seatsAvailable >= seatsNeeded`)
- **Error Cases**:
  - `400 Bad Request` -> `{ code: 'INVALID_PARAMS', message: 'Missing pickup or drop-off destination' }`

#### `createRideAlert(alertData: Omit<RideAlert, 'id' | 'createdAt' | 'status'>): Promise<RideAlert>`
- **HTTP**: `POST /api/v1/alerts`
- **Authentication**: Required
- **Inputs**:
  - `alertData`: `{ userId: string; origin: string; destination: string; when: string; seatsNeeded: number; from?: { name: string; lat: number; lng: number }; to?: { name: string; lat: number; lng: number } }`
- **Output**: `RideAlert`
- **Error Cases**:
  - `400 Bad Request` -> `{ code: 'VALIDATION_ERROR', message: 'Missing destination or travel date' }`
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`

#### `getMyAlerts(userId: string): Promise<RideAlert[]>`
- **HTTP**: `GET /api/v1/users/:userId/alerts`
- **Authentication**: Required
- **Inputs**:
  - `userId: string`
- **Output**: `RideAlert[]` (Active alerts only)
- **Error Cases**:
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`

#### `cancelAlert(alertId: string): Promise<boolean>`
- **HTTP**: `DELETE /api/v1/alerts/:alertId`
- **Authentication**: Required
- **Inputs**:
  - `alertId: string`
- **Output**: `boolean`
- **Error Cases**:
  - `401 Unauthorized` -> `{ code: 'UNAUTHORIZED', message: 'Authentication required' }`
  - `404 Not Found` -> `{ code: 'ALERT_NOT_FOUND', message: 'Alert does not exist' }`

---

## 2. Complete Data Models

### 2.1 User
```ts
export interface User {
  id: string;                    // Unique identifier (e.g. 'usr_1740000000_abcd')
  name: string;                  // Full display name
  email: string;                 // Academic email (e.g. 'alice@nust.edu.pk')
  universityDomain: string;      // Normalized academic domain (e.g. 'nust.edu.pk')
  createdAt: string;             // ISO 8601 timestamp
  rating?: number | null;        // Optional average rating (1.0 to 5.0) or null
  avatarUrl?: string;            // Optional profile picture URL
  role?: string;                 // Optional role (e.g. 'student', 'faculty', 'driver')
}
```

### 2.2 Place
```ts
export interface Place {
  id: string;                    // Unique place ID (e.g. 'photon-123456-1740000000')
  name: string;                  // Primary place name or street (e.g. 'SEECS Gate')
  area: string;                  // Suburb, city or district (e.g. 'H-12, Islamabad')
  lat: number;                   // Latitude in decimal degrees (-90.0 to 90.0)
  lng: number;                   // Longitude in decimal degrees (-180.0 to 180.0)
}
```

### 2.3 Route & RouteResult
```ts
export interface RouteResult {
  coordinates: [number, number][]; // Ordered list of [latitude, longitude] pairs
  distanceKm: number;              // Total driving distance in kilometers
  durationMins: number;            // Total driving duration in minutes
  summary?: string;                // Primary highway or road name
  isFallback?: boolean;            // Flag indicating whether straight-line fallback was used
}
```

### 2.4 Ride
```ts
export type RideStatus = 'scheduled' | 'active' | 'completed' | 'cancelled';

export interface RideLocation {
  name: string;
  lat: number;
  lng: number;
  area?: string;
  placeId?: string;
}

export interface RideStop {
  placeId: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  estimatedTime?: string;
}

export interface Ride {
  id: string;                                          // Unique ride identifier
  driverId: string;                                    // ID of the driver offering the ride
  ownerId?: string;                                    // Owner user ID (same as driverId)
  origin: string;                                      // Pickup description / place name
  destination: string;                                 // Destination place name
  originPlaceId?: string;                              // Optional place ID for origin
  destinationPlaceId?: string;                         // Optional place ID for destination
  departureTime: string;                               // ISO 8601 departure timestamp
  departAt?: string;                                   // Alias for departureTime
  seatsTotal: number;                                  // Total vehicle capacity offered
  seatsAvailable: number;                              // Current bookable seats
  seatsBooked?: number;                                // Sum of seats in accepted requests
  seats?: number;                                      // Alias for seatsTotal
  price: number;                                       // Price per seat in PKR
  status: RideStatus;                                  // 'scheduled' | 'active' | 'completed' | 'cancelled'
  createdAt: string;                                   // ISO 8601 creation timestamp
  driver?: User;                                       // Hydrated driver profile
  stops?: RideStop[];                                  // Intermediate stops (0 to 3)
  from?: RideLocation | { name: string; lat: number; lng: number };
  to?: RideLocation | { name: string; lat: number; lng: number };
  routePolyline?: [number, number][];                  // Raw driving polyline [lat, lng][]
  samplePoints?: [number, number][];                   // Sampled waypoints along polyline
  distanceKm?: number;                                 // Route distance in km
  durationMins?: number;                               // Route duration in minutes
  distance?: number;                                   // Alias for distanceKm
  duration?: number;                                   // Alias for durationMins
  repeat?: string | string[];                          // 'once' | 'daily' | 'weekdays' | string[]
  vehicle?: {
    type: 'car' | 'bike';                              // Supported vehicle categories
    modelAndColor?: string;                            // e.g. 'Honda Civic (White)'
  };
  preferences?: {
    sameUniversityOnly: boolean;                       // Enforces university domain matching
    notes?: string;                                    // Custom ride instructions
  };
}

export interface MatchedRide extends Ride {
  matchLabel?: string;                                 // 'On your way' | 'Near your stop (~X.X km)' | 'Drops near destination'
  pickupDistanceKm?: number;                           // Distance from passenger pickup to route
  dropDistanceKm?: number;                             // Distance from passenger drop-off to route
}
```

### 2.5 RideRequest
```ts
export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

export interface RideRequest {
  id: string;                     // Unique request ID (e.g. 'req_1740000000_abcd')
  rideId: string;                 // Target ride ID
  passengerId: string;            // User ID of the passenger
  passengerName: string;          // Name of the passenger
  pickup: {                       // Selected pickup coordinate
    name: string;
    lat: number;
    lng: number;
  };
  pickupPlaceId?: string;         // Optional reference place ID
  seats: number;                  // Number of seats requested (default 1)
  status: RequestStatus;          // 'pending' | 'accepted' | 'rejected' | 'cancelled'
  createdAt: string;              // ISO 8601 creation timestamp
  requestedAt?: string;           // Alias for createdAt
  respondedAt?: string;           // ISO 8601 timestamp when driver responded
  passenger?: Partial<User>;      // Hydrated passenger profile
  ride?: Partial<Ride>;           // Hydrated ride details
}
```

### 2.6 Notification
```ts
export type NotificationType =
  | 'ride_posted'
  | 'request_received'
  | 'request_accepted'
  | 'request_rejected'
  | 'request_cancelled'
  | 'ride_cancelled'
  | 'ride_available'
  | 'ride_reminder';

export interface Notification {
  id: string;                     // Unique notification ID (e.g. 'notif_1740000000_abcd')
  userId: string;                 // Target recipient user ID
  type: NotificationType;         // Event category
  title: string;                  // Short header (e.g. 'New ride request')
  body: string;                   // Human readable description
  rideId?: string;                // Optional reference ride ID
  requestId?: string;             // Optional reference request ID
  createdAt: string;              // ISO 8601 creation timestamp
  readAt: string | null;          // ISO 8601 read timestamp or null if unread
}
```

### 2.7 RideAlert
```ts
export interface RideAlert {
  id: string;                     // Unique alert ID (e.g. 'alt-1740000000')
  userId: string;                 // User ID requesting the notification
  origin: string;                 // Desired pickup name
  destination: string;            // Desired destination name
  when: string;                   // Date/time constraint (e.g. 'today', '2026-10-27')
  seatsNeeded: number;            // Minimum seats required
  createdAt: string;              // ISO 8601 timestamp
  status: 'active' | 'cancelled' | 'fulfilled';
  from?: { name: string; lat: number; lng: number };
  to?: { name: string; lat: number; lng: number };
}
```

---

## 3. Frontend Business Rules

### 3.1 Signup Email Validation & University Domain Derivation
1. **Academic Suffix Requirement**:
   Emails must end with one of the configured academic domain suffixes:
   `['.edu', '.edu.pk', '.ac.pk', '.ac.uk', '.edu.au', '.ac.in', '.edu.in']`.
   In production, signups with non-academic emails are strictly rejected with `"Please use your university email."` (bypassed in development mode).
2. **University Domain Normalization Algorithm**:
   - Extract the full host after `@` and convert to lowercase.
   - Split domain into dot-separated parts.
   - If domain parts <= 2 (e.g. `stanford.edu`), `universityDomain = domain`.
   - If the domain ends with a 2-part academic suffix (e.g. `.edu.pk`, `.ac.uk`) and contains >= 3 parts, take the last 3 parts:
     - Example: `student@seecs.nust.edu.pk` -> `nust.edu.pk`
     - Example: `ali@fast.edu.pk` -> `fast.edu.pk`
   - Otherwise, take the last 2 parts (e.g. `alice@cs.harvard.edu` -> `harvard.edu`).

### 3.2 OTP Authentication Behavior
1. **Length**: Exactly 4 digits (`OTP_LENGTH = 4`).
2. **Development Bypass**: Entering `'1234'` or `'123456'` immediately verifies in dev environments.
3. **Resend Cooldown**: A strict 40-second countdown timer runs after each OTP issuance. The user cannot trigger resend until the countdown reaches 0.
4. **Attempt Limit & Lockout**:
   - After 5 consecutive invalid OTP submissions (`newAttempts >= 5`), the verification view locks into phase `'locked'`.
   - Lockout duration: 30 seconds.
   - During lockout, inputs are disabled. When the 30-second timer expires, the form resets to `'idle'` and attempt count returns to 0.

### 3.3 Route Matching & Label Thresholds
1. **Haversine Distance Metric**:
   Distance between any two coordinate pairs `(lat1, lon1)` and `(lat2, lon2)` is calculated using the spherical Haversine formula with Earth radius `R = 6371` km.
2. **Match Radius**:
   `MATCH_RADIUS_KM = 2.0` (2 kilometers).
3. **Polyline Sampling (`samplePolyline`)**:
   Driving routes are sampled every `1.0 km` (`everyKm = 1`). Points are linearly interpolated between polyline vertices when accumulated distance surpasses 1 km. The final route coordinate is always appended if it is > 0.1 km from the last sampled point.
4. **Route Waypoints Ordering (`getRideRoutePoints`)**:
   - Combines sampled polyline points and named stops.
   - Computes cumulative distance (`distKm`) monotonically from origin to destination.
   - Intermediate named stops are slotted into the sequence at the point of minimal orthogonal distance.
5. **Matching Criteria**:
   A ride matches requested pickup `from` and drop-off `to` if and only if:
   - There exists a route point `i` where `Haversine(from, point[i]) <= 2.0 km`.
   - There exists a subsequent route point `j > i` (`point[j].distKm >= point[i].distKm`) where `Haversine(to, point[j]) <= 2.0 km`.
6. **Match Labels**:
   - `pickupDistanceKm <= 0.5 km`: `"On your way"`
   - `0.5 km < pickupDistanceKm <= 2.0 km`: `"Near your stop (~X.X km)"`
   - Destination-only match (`toPlace` provided, no `fromPlace`): `"Drops near destination"`

### 3.4 Price Suggestion Formula
Suggested driver price per passenger seat is calculated using:
$$\text{RawPrice} = \frac{\text{distanceKm} \times \text{COST\_PER\_KM}}{\text{seatsTotal} + 1}$$
Where:
- `COST_PER_KM = 30` PKR.
- Default distance is 5 km if route has not yet resolved.
- Rounding: Rounded to the nearest multiple of 10 PKR:
  $$\text{suggestedPrice} = \max(10, \text{round}(\text{RawPrice} / 10) \times 10)$$
- Currency: Pakistani Rupee (`PKR`), formatted with the prefix `"Rs. "` (e.g. `"Rs. 150"`).

### 3.5 Seat Rules & Allowed Status Transitions
1. **Seat Calculation**:
   - `seatsTotal`: Capacity defined by driver (Bike = 1, Car = 1 to 6).
   - `seatsBooked`: Dynamically calculated as $\sum \text{seats}$ of all requests on the ride with status `'accepted'`.
   - `seatsAvailable`: $\max(0, \text{seatsTotal} - \text{seatsBooked})$.
2. **Ride Status Transitions**:
   - `createRide`: Initial status is `'scheduled'`.
   - Driver marks ride active or ongoing: `'scheduled'` -> `'active'`.
   - Driver finishes trip: `'active'` -> `'completed'`.
   - Driver cancels trip (`cancelRide`): `'scheduled' | 'active'` -> `'cancelled'`.
     - Automatically emits `'ride_cancelled'` notifications to all passengers with `'pending'` or `'accepted'` requests.
3. **RideRequest Status Transitions**:
   - `requestRide`: Initial status is `'pending'`.
     - Validates that user is logged in.
     - Validates user is not requesting their own ride (`ride.driverId !== passengerId`).
     - Validates no existing `'pending'` or `'accepted'` request exists for this user on this ride.
     - Validates `seatsRequested <= seatsAvailable`.
   - `acceptRequest`: `'pending'` -> `'accepted'`.
     - Only callable by ride owner/driver.
     - Validates that `seatsAvailable >= request.seats`.
     - Updates `respondedAt = now()`.
   - `rejectRequest`: `'pending'` -> `'rejected'`.
     - Only callable by ride owner/driver.
     - Updates `respondedAt = now()`.
   - `cancelRequest`: `'pending' | 'accepted'` -> `'cancelled'`.
     - Callable by passenger.
     - Restores available seats on the ride if previous status was `'accepted'`.
     - Updates `respondedAt = now()`.

### 3.6 "Same University Only" Constraint
- When a driver checks `"Same university only"`, the ride is saved with `preferences: { sameUniversityOnly: true }`.
- When filtering search results in `searchRides` and `checkAvailability`:
  - If `r.preferences?.sameUniversityOnly` is true:
    - Compare `driver.universityDomain` with `currentUser.universityDomain`.
    - If either domain is missing or they do not match, the ride is omitted from results.
  - Rides owned by the currently authenticated user (`r.driverId === currentUserId`) are always excluded from search results.

### 3.7 Notification Events & Trigger Matrix
| Event Trigger | Notification Type | Recipient | Title | Body Template |
|---|---|---|---|---|
| Driver posts ride | `ride_posted` | Ride Owner | `"Ride posted"` | `"Your ride to {destination} is live"` |
| Ride posted matches active alert | `ride_available` | Alert Owner | `"Ride available"` | `"A ride to {destination} is now available"` |
| Passenger requests seat | `request_received` | Ride Owner | `"New ride request"` | `"{passengerName} wants {seats} seat(s) on your ride to {destination}"` |
| Driver accepts seat request | `request_accepted` | Passenger | `"Request accepted"` | `"{ownerName} accepted your request to {destination}"` |
| Driver declines seat request | `request_rejected` | Passenger | `"Request declined"` | `"{ownerName} declined your request to {destination}"` |
| Passenger cancels request | `request_cancelled` | Ride Owner | `"Request cancelled"` | `"{passengerName} cancelled their request for your ride to {destination}"` |
| Driver cancels ride | `ride_cancelled` | All Active Passengers | `"Ride cancelled"` | `"The ride to {destination} was cancelled by the driver"` |
| 1 hour before departure (0-60 min) | `ride_reminder` | Passenger & Driver | `"Ride Reminder"` | `"Your ride to {destination} departs in {minsLeft} minutes"` |

---

## 4. External Services & Network Call Specifications

The frontend communicates with the following external public GIS and routing services:

### 4.1 Photon (Komoot)
- **Primary Place Autocomplete**:
  - **URL**: `https://photon.komoot.io/api/?q={query}&limit=6`
  - **Method**: `GET`
  - **Query Parameters**:
    - `q`: Search query string (encoded via `encodeURIComponent`).
    - `limit`: `6`
  - **Payload Sent**: None (GET request).
  - **Response Handling**: Extracts `features` array. Maps properties `osm_id`, `name`, `street`, `district`, `city`, `county`, `country`, and geometry `coordinates: [lng, lat]`.
- **Reverse Geocoding**:
  - **URL**: `https://photon.komoot.io/reverse?lon={lng}&lat={lat}&lang=en`
  - **Method**: `GET`
  - **Timeout**: 5000 ms via `AbortController`.
  - **Payload Sent**: None.
  - **Response Handling**: Extracts first feature properties; formats label as `"{area}, {city}"`.

### 4.2 Nominatim (OpenStreetMap)
- **Reverse Geocoding Fallback**:
  - **URL**: `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1&lat={lat}&lon={lng}`
  - **Method**: `GET`
  - **Headers**: `Accept-Language: en`
  - **Rate Limiting**: Strictly throttled by client-side queue to at most 1 request per 1000 ms.
  - **Timeout**: 6000 ms.
  - **Response Handling**: Extracts `address.suburb`, `neighbourhood`, `city_district`, `city`, `town`, `village`.
- **Search Fallback**:
  - **URL**: `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q={query}`
  - **Method**: `GET`
  - **Rate Limiting**: Throttled to 1 request per second.
  - **Timeout**: 6000 ms.
- **GPS Coordinates Labeling**:
  - **URL**: `https://nominatim.openstreetmap.org/reverse?format=json&lat={lat}&lon={lng}&zoom=16&addressdetails=1`
  - **Method**: `GET`
  - **Timeout**: 4000 ms.
  - **Fallback**: Returns `'Current location'` if timeout or network failure occurs.

### 4.3 OSRM (Open Source Routing Machine)
- **Driving Route**:
  - **URL**: `https://router.project-osrm.org/route/v1/driving/{from.lng},{from.lat};{to.lng},{to.lat}?overview=full&geometries=geojson`
  - **Method**: `GET`
  - **Timeout**: 6000 ms.
  - **Payload Sent**: None.
  - **Caching**: Results cached in memory by key `"${lng1},${lat1};${lng2},${lat2}"`.
  - **Response Handling**: Converts GeoJSON `coordinates` (`[lng, lat]`) to Leaflet format `[lat, lng]`. Computes `distanceKm = round(route.distance / 100) / 10` and `durationMins = max(1, round(route.duration / 60))`.
  - **Offline/Failure Fallback**: Straight-line Haversine distance with 1.3 road winding factor and assumed 30 km/h average speed: `durationMins = max(2, round((dist / 30) * 60))`.
- **Multi-Stop Driving Route**:
  - **URL**: `https://router.project-osrm.org/route/v1/driving/{lng1},{lat1};{lng2},{lat2};...;{lngN},{latN}?overview=full&geometries=geojson`
  - **Method**: `GET`
  - **Timeout**: 6500 ms.
  - **Caching**: Cached in memory by semicolon-delimited coordinates.
  - **Fallback**: Multi-segment straight-line path connecting stops with 1.3 winding factor.

### 4.4 OpenStreetMap Raster Tiles
- **Map Tile Server**:
  - **URL**: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`
  - **Method**: `GET`
  - **Usage**: Loaded by Leaflet `<TileLayer />` in `OfferMapPreview.tsx` and `MapView.tsx`.
  - **Attribution**: `&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors`.
  - **Max Zoom**: 19.
