import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from '../components/Sidebar';
import { SidebarProvider } from '../context/SidebarContext';
import { DevTools } from '../components/DevTools';
import { NotificationToastBanner } from '../components/NotificationToastBanner';

const BottomNavLayout = () => {
  const location = useLocation();
  const isHome = location.pathname === '/';

  return (
    <SidebarProvider>
      <div className="flex flex-col h-screen bg-bg overflow-hidden relative w-full">
        {/* Slide-over Sidebar Panel (opened via hamburger button) */}
        <Sidebar />

        {/* Full-width Main Content Area */}
        <main
          className={
            isHome
              ? 'flex-1 w-full overflow-hidden relative flex flex-col'
              : 'flex-1 w-full overflow-y-auto relative'
          }
          style={
            !isHome
              ? {
                  paddingBottom:
                    'calc(env(safe-area-inset-bottom, 12px) + 24px)',
                }
              : undefined
          }
        >
          <Outlet />
        </main>

        {/* Live Notification Toast Banner */}
        <NotificationToastBanner />

        {/* Dev Tools (only mounts and renders when import.meta.env.DEV is true) */}
        <DevTools />
      </div>
    </SidebarProvider>
  );
};

export default BottomNavLayout;


