# Backend Spec (source of truth for the backend and the HTTP client)

This spec refines docs/API_CONTRACT.md. If the two differ, THIS file wins.

## 0. Conventions
- Base path /api/v1. JSON uses camelCase. IDs are opaque strings (UUID). Money is
  an integer in PKR. Datetimes: the client sends ISO 8601 with an offset, the
  server stores UTC and returns ISO 8601 with Z.
- Errors: HTTP status plus the body {"code": string, "message": string} (optional
  "retryAfterSeconds", "attemptsLeft", "fields"). Validation errors are 400 with
  code VALIDATION_ERROR and a friendly message.
- Auth: Authorization: Bearer <accessToken> (JWT, 15 minutes). Refresh token: 30
  days, rotating, stored hashed.
- IDENTITY COMES ONLY FROM THE TOKEN. The server ignores any userId, passengerId,
  driverId, currentUserId or universityDomain sent by a client.
- Other users only ever see PublicUser = {id, name, rating|null, avatarUrl|null}.
  Never expose another user's email, password hash or universityDomain.
- Places, geocoding, routing and map tiles stay in the browser (Photon,
  Nominatim, OSRM, OSM tiles). Recent places stay in localStorage. The backend has
  no /places endpoints in v1.

## 1. Decisions that differ from API_CONTRACT.md
1. Error body is flat {code, message}.
2. Paths with a userId are replaced by /me/... paths (the user comes from the token).
3. Auth endpoints (signup, login, refresh, logout) are added. Notifications
   endpoints and a WebSocket are added.
4. Ride responses contain only canonical fields (no ownerId, departAt, seats,
   distance, duration aliases). The frontend adapter adds aliases.
5. Search uses departAfter/departBefore (ISO) instead of the "when" string; the
   client converts today/tomorrow/soon in the user's timezone.
6. List and search responses omit routePolyline (only GET /rides/{id} and
   /me/rides/offered include it). samplePoints are always included.
7. Reviews: endpoint exists but returns [] for now. User.rating is null.
8. Ride start/complete endpoints are added although the UI does not call them yet.

## 2. Endpoints
Auth
- POST /auth/signup {name,email,password} -> 201 {user}. Creates an UNVERIFIED
  account and sends no email. Existing verified email: 409 EMAIL_EXISTS. Existing
  unverified email: update name and password and return 201.
- POST /auth/otp/send {email} -> {ok:true}. Sends a code. Also used for resend.
  Always answers ok even for unknown emails. 40 s cooldown (429 COOLDOWN_ACTIVE
  with retryAfterSeconds), at most 5 sends per hour (429 RATE_LIMITED).
- POST /auth/otp/resend {email}: identical to /auth/otp/send.
- POST /auth/otp/verify {email,code} -> {accessToken, refreshToken, user}.
- POST /auth/login {email,password} -> {accessToken, refreshToken, user}. Not
  verified: 403 EMAIL_NOT_VERIFIED. Wrong data: 401 INVALID_CREDENTIALS (never say
  which part was wrong).
- POST /auth/refresh {refreshToken} -> new pair (the old one is revoked).
- POST /auth/logout {refreshToken} -> {ok:true}.
- GET /auth/me -> User, or 401 UNAUTHORIZED.
Users
- GET /users/{id} -> PublicUser (login required, 404 USER_NOT_FOUND).
- GET /users/{id}/reviews -> [].
- PATCH /users/me {name?, avatarUrl?} -> User.
Rides (all need login)
- POST /rides -> 201 Ride.
- GET /rides/{id} -> Ride (with routePolyline and driver).
- GET /rides and GET /rides/available -> Ride[] (limit default 20, max 50, offset).
  Excludes my own, non scheduled, already departed, and rides blocked by the
  same-university rule. "available" also needs seatsAvailable > 0.
- POST /rides/search and POST /rides/check-availability -> MatchedRide[]
  body {fromPlace?, toPlace?, departAfter?, departBefore?, seats?, sort?, limit?,
  offset?}; fromPlace/toPlace are {name, lat, lng, area?}; at least one is
  required (else 400 INVALID_SEARCH_PARAMS). sort is best|cheapest|earliest|closest.
  check-availability additionally requires seats <= seatsAvailable (default 1).
- POST /rides/{id}/cancel, /start, /complete -> Ride (owner only).
- GET /rides/{id}/requests -> RideRequest[] (owner only).
- POST /rides/{id}/requests {pickup?, seats?} -> 201 RideRequest.
- GET /me/rides/offered -> Ride[] (with seatsBooked, seatsAvailable,
  pendingRequestsCount, routePolyline).
- GET /me/rides/joined -> JoinedRide[].
- GET /me/requests/incoming -> IncomingRequest[]. GET /me/requests/outgoing ->
  MyRequest[].
- POST /requests/{id}/accept | /reject | /cancel -> RideRequest.
- POST /alerts -> 201 RideAlert. GET /me/alerts -> RideAlert[] (active only).
  DELETE /alerts/{id} -> {ok:true}.
Notifications (own only)
- GET /notifications?limit=30&before=<iso> -> Notification[] newest first.
- GET /notifications/unread-count -> {count}.
- POST /notifications/{id}/read -> Notification. POST /notifications/read-all ->
  {updated:n}.
- WebSocket /ws/notifications?token=<accessToken>: pushes
  {"type":"notification","data":Notification}; invalid token closes with 4401.
Health: GET /health -> {status:"ok", env}.

## 3. JSON shapes
- User: {id,name,email,universityDomain,createdAt,rating,avatarUrl}.
- Ride: {id, driverId, origin, destination, from, to, stops, departureTime,
  seatsTotal, seatsBooked, seatsAvailable, price, status, createdAt, samplePoints,
  routePolyline?, distanceKm, durationMins, repeat, vehicle, preferences, driver,
  pendingRequestsCount?}. origin and destination are the names of from and to.
  from/to = {name,lat,lng,area?,placeId?}. stops = [{placeId,name,area,lat,lng,
  estimatedTime?}] (max 3). repeat = "once"|"daily"|"weekdays"|string[].
  vehicle = {type:"car"|"bike", modelAndColor?}. preferences =
  {sameUniversityOnly:boolean, notes?}. status = scheduled|active|completed|
  cancelled. driver = PublicUser.
- MatchedRide = Ride + {matchLabel, pickupDistanceKm, dropDistanceKm}.
- RideRequest: {id, rideId, passengerId, passengerName, pickup:{name,lat?,lng?},
  pickupPlaceId?, seats, status(pending|accepted|rejected|cancelled), createdAt,
  respondedAt|null, rideFull?}.
- IncomingRequest = RideRequest + {passenger: PublicUser, ride: Ride}.
  MyRequest = RideRequest + {ride: Ride, driver: PublicUser}.
  JoinedRide = Ride + {requestId, requestStatus, seatsRequested, driverName}
  (copy the exact field names from the TypeScript type in the frontend).
- Notification: {id,userId,type,title,body,rideId?,requestId?,createdAt,readAt|null}.
- RideAlert: {id,userId,origin,destination,when,seatsNeeded,createdAt,
  status(active|cancelled|fulfilled),from?,to?,departAfter?,departBefore?,
  fulfilledRideId?}.

## 4. Rules
Signup and domain
- name 2-60 chars; password at least 8 chars with a letter and a digit.
- The email must end with one of ACADEMIC_SUFFIXES [.edu, .edu.pk, .ac.pk, .ac.uk,
  .edu.au, .ac.in, .edu.in] (settings); in APP_ENV=dev with ALLOW_ANY_EMAIL=true
  any email is accepted. Message: "Please use your university email."
- universityDomain: lowercase host after @; if it has 2 or fewer labels keep it;
  if it ends with a two-part academic suffix (.edu.pk, .ac.uk, ...) and has 3 or
  more labels take the last 3; otherwise take the last 2. Examples:
  student@seecs.nust.edu.pk -> nust.edu.pk, ali@fast.edu.pk -> fast.edu.pk,
  alice@cs.harvard.edu -> harvard.edu, a@ox.ac.uk -> ox.ac.uk.
OTP
- OTP_LENGTH (default 4; move frontend and backend to 6 before launch), expiry 10
  minutes, stored as an HMAC hash, constant-time compare, a new code invalidates
  older ones. In APP_ENV=dev, DEV_FIXED_OTP=1234 forces the code.
- Errors: 400 INVALID_OTP (with attemptsLeft), 403 OTP_LOCKED (retryAfterSeconds
  30) after 5 consecutive wrong attempts (the counter resets when the lock ends),
  410 OTP_EXPIRED ("Please request a new code"). After 10 wrong attempts in total
  the code is invalidated and answers 410 OTP_EXPIRED.
Matching (port src/services/matching.ts and src/services/route.ts exactly)
- Haversine with R = 6371 km. MATCH_RADIUS_KM = 2.0.
- samplePolyline every 1 km with linear interpolation; append the final
  coordinate if it is more than 0.1 km from the last sample. The server computes
  samplePoints from routePolyline (never trust client samplePoints).
- Route points = samples plus named stops, each with cumulative distKm; stops are
  slotted at the point of minimal distance.
- A ride matches from -> to when there is a point i within 2 km of from and a
  later point j (distKm >= point i's distKm) within 2 km of to. Use the pair that
  minimizes pickup distance + drop distance.
- Labels: pickupDistanceKm <= 0.5 -> "On your way"; <= 2.0 -> "Near your stop
  (~X.X km)"; only toPlace given -> match on any point within 2 km of the
  destination and label "Drops near destination".
- Sorting: best = smallest pickupDistance + dropDistance then earliest; closest =
  smallest pickupDistance; earliest = departureTime ascending; cheapest = price
  ascending.
- Search excludes: my own rides, rides not scheduled, already departed, full for
  the requested seats, and rides with preferences.sameUniversityOnly = true whose
  driver's universityDomain differs from mine.
Seats and statuses
- seatsBooked = sum of seats of accepted requests. seatsAvailable = max(0,
  seatsTotal - seatsBooked). Bike = 1 seat, car 1-6. Price 0-5000.
- Ride: scheduled -> active -> completed; cancel allowed from scheduled or active.
  Cancelling notifies every passenger with a pending or accepted request
  (ride_cancelled) and cancels those requests.
- createRide validation: departure at least 5 minutes in the future, from and to
  more than 300 m apart, at most 3 stops, polyline at most 3000 points,
  coordinates in range, notes at most 140 chars.
- Request: not my own ride, ride scheduled and not departed, no other pending or
  accepted request of mine on it, seats <= seatsAvailable. Accept: owner only,
  request pending, ride scheduled, seatsAvailable >= seats, lock the ride row in
  one transaction. Reject: owner only, pending. Cancel: passenger only, pending or
  accepted (frees seats). respondedAt is set on accept, reject and cancel.
Alerts
- When a ride is created, every active alert of another user whose from/to
  coordinates match it (same matching, same-university rule, seatsNeeded <= ride
  seats, and departure inside departAfter/departBefore when given) becomes
  fulfilled with fulfilledRideId and its owner is notified.
Notifications (title / body)
- ride_posted -> owner: "Ride posted" / "Your ride to {destination} is live".
- ride_available -> alert owner: "Ride available" / "A ride to {destination} is now
  available".
- request_received -> ride owner: "New ride request" / "{passengerName} wants
  {seats} seat(s) on your ride to {destination}".
- request_accepted -> passenger: "Request accepted" / "{ownerName} accepted your
  request to {destination}".
- request_rejected -> passenger: "Request declined" / "{ownerName} declined your
  request to {destination}".
- request_cancelled -> ride owner: "Request cancelled" / "{passengerName}
  cancelled their request for your ride to {destination}".
- ride_cancelled -> pending and accepted passengers: "Ride cancelled" / "The ride
  to {destination} was cancelled by the driver".
- ride_reminder -> owner and accepted passengers, once, when departure is within
  the next 60 minutes: "Ride Reminder" / "Your ride to {destination} departs in
  {minsLeft} minutes".
Security
- argon2 password hashing, rate limits on login (5 failures per 10 minutes per
  IP+email) and signup, CORS only from CORS_ORIGINS, no secrets in the repo, never
  log passwords, tokens or OTP codes (except the console email backend in dev).
