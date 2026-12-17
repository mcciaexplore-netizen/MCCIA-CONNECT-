import { Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { Toaster } from 'react-hot-toast';
import { useData } from './context/DataContext';
import { callingMayOpen } from './lib/nav';
import { homeFor, usePublicSettings } from './lib/utils';
import type { Role } from './types';
import Layout from './components/layout/Layout';
import { Applets, Applications, AuditLogs, Calendar, Calling, ClientProfile, Clients, Companies, CompanyDetail, Coordinators, CreateBooking, Dashboard, FormBuilder, MyAccount, MyClients, MyDashboard, MySchedule, MySlots, MyTickets, preload, PreDevBriefs, Settings, SlotManager, TicketDetail, Tickets, WorkshopDetail, Workshops } from './lib/pages';
import BookingPage from './pages/public/BookingPage';
import ConfirmationPage from './pages/public/ConfirmationPage';
import FeedbackPage from './pages/public/FeedbackPage';
import PreDevBriefPage from './pages/public/PreDevBriefPage';
import FormPage from './pages/public/FormPage';
import Landing from './pages/public/Landing';
import Login from './pages/Login';

/** Needs a signed-in user with the given role; anyone else is sent to login or to their own home. */
function ProtectedRoute({ role }: { role: Role }) {
  const { authLoading, role: current, callingOnly } = useData();
  const { pathname } = useLocation();
  const area = callingOnly ? 'super_admin' : current; // somebody who only calls uses the admin screens, view only
  useEffect(() => {
    if (area === role) preload(role); // the rest of their screens, fetched quietly while the first one shows
  }, [area, role]);
  if (authLoading) return <p className="p-8 text-slate-500">Loading…</p>;
  if (!current) return <Navigate to="/login" replace />;
  if (area !== role || (callingOnly && !callingMayOpen(pathname))) return <Navigate to={homeFor(current, callingOnly)} replace />;
  return <Layout />;
}

/** / : signed-in staff go to their own dashboard, everyone else sees the landing page. */
function Home() {
  const { authLoading, role, callingOnly } = useData();
  if (authLoading) return null;
  return role ? <Navigate to={homeFor(role, callingOnly)} replace /> : <Landing />;
}

export default function App() {
  const { brand } = usePublicSettings();
  useEffect(() => {
    document.title = brand.name;
  }, [brand.name]);
  return (
    <>
      <Suspense fallback={<p role="status" className="animate-pulse p-8 text-center text-ink-2">Loading…</p>}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />

        <Route path="/admin" element={<ProtectedRoute role="super_admin" />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="tickets" element={<Tickets />} />
          <Route path="tickets/:ticketId" element={<TicketDetail />} />
          <Route path="clients" element={<Clients />} />
          <Route path="clients/:clientId" element={<ClientProfile />} />
          <Route path="companies" element={<Companies />} />
          <Route path="companies/:companyId" element={<CompanyDetail />} />
          <Route path="coordinators" element={<Coordinators />} />
          <Route path="create-booking" element={<CreateBooking />} />
          <Route path="form-builder" element={<FormBuilder />} />
          <Route path="form-builder/module/:moduleId" element={<FormBuilder />} />
          <Route path="form-builder/form/:formId" element={<FormBuilder />} />
          <Route path="slot-manager" element={<SlotManager />} />
          <Route path="audit-logs" element={<AuditLogs />} />
          <Route path="settings" element={<Settings />} />
          <Route path="account" element={<MyAccount />} />
          <Route path="applications" element={<Applications />} />
          <Route path="applets" element={<Applets />} />
          <Route path="workshops" element={<Workshops />} />
          <Route path="workshops/:workshopId" element={<WorkshopDetail />} />
          <Route path="predev-briefs" element={<PreDevBriefs />} />
          <Route path="calling" element={<Calling />} />
          <Route path="calling/:cardId" element={<Calling />} />
        </Route>

        <Route path="/coordinator" element={<ProtectedRoute role="coordinator" />}>
          <Route path="dashboard" element={<MyDashboard />} />
          <Route path="tickets" element={<MyTickets />} />
          <Route path="tickets/:ticketId" element={<TicketDetail />} />
          <Route path="clients" element={<MyClients />} />
          <Route path="clients/:clientId" element={<ClientProfile />} />
          <Route path="schedule" element={<MySchedule />} />
          <Route path="slots" element={<MySlots />} />
          <Route path="create-booking" element={<CreateBooking />} />
          <Route path="account" element={<MyAccount />} />
          <Route path="applications" element={<Applications />} />
          <Route path="predev-briefs" element={<PreDevBriefs />} />
          <Route path="calling" element={<Calling />} />
          <Route path="calling/:cardId" element={<Calling />} />
        </Route>

        <Route path="/book/:moduleSlug" element={<BookingPage />} />
        <Route path="/confirmed/:bookingId" element={<ConfirmationPage />} />
        <Route path="/feedback/:token" element={<FeedbackPage />} />
        <Route path="/predev/:token" element={<PreDevBriefPage />} />
        <Route path="/form/:slug" element={<FormPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      <Toaster position="top-right" />
    </>
  );
}
