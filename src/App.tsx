import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ProtectedRoute } from './components/ProtectedRoute';

// Layouts
import BottomNavLayout from './layouts/BottomNavLayout';
import AuthLayout from './layouts/AuthLayout';

// Auth Pages
import Welcome from './pages/Welcome';
import Login from './pages/Login';
import Signup from './pages/Signup';
import VerifyEmail from './pages/VerifyEmail';

// App Pages
import Home from './pages/Home';
import Search from './pages/Search';
import Offer from './pages/Offer';
import Rides from './pages/Rides';
import RideDetail from './pages/RideDetail';
import Profile from './pages/Profile';
import Request from './pages/Request';
import Notifications from './pages/Notifications';

function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <Routes>
            {/* Auth Routes */}
            <Route element={<AuthLayout />}>
              <Route path="/welcome" element={<Welcome />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
            </Route>
            
            <Route path="/verify-email" element={<VerifyEmail />} />

            {/* Protected App Routes */}
            <Route element={
              <ProtectedRoute>
                <BottomNavLayout />
              </ProtectedRoute>
            }>
              <Route path="/" element={<Home />} />
              <Route path="/offer" element={<Offer />} />
              <Route path="/post" element={<Navigate to="/offer" replace />} />
              <Route path="/request" element={<Request />} />
              <Route path="/rides" element={<Rides />} />
              <Route path="/rides/:id" element={<RideDetail />} />
              <Route path="/my-rides" element={<Navigate to="/rides" replace />} />
              <Route path="/search" element={<Search />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
          </Routes>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
