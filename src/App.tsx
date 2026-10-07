import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { RoleProvider } from './context/RoleContext';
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
import PostRide from './pages/PostRide';
import Profile from './pages/Profile';
import MyRides from './pages/MyRides';

function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <RoleProvider>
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
              <Route path="/search" element={<Search />} />
              <Route path="/post" element={<PostRide />} />
              <Route path="/my-rides" element={<MyRides />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
          </Routes>
        </RoleProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
