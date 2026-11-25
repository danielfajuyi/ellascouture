import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import { RequireAuth, RequireAdmin } from './components/Guards'
import Home from './pages/Home'
import Shop from './pages/Shop'
import Product from './pages/Product'
import CustomOrder from './pages/CustomOrder'
import GiftCards from './pages/GiftCards'
import Booking from './pages/Booking'
import Contact from './pages/Contact'
import About from './pages/About'
import Gallery from './pages/Gallery'
import Login from './pages/Login'
import AuthCallback from './pages/AuthCallback'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import PaymentCallback from './pages/PaymentCallback'
import Receipt from './pages/Receipt'
import PublicInvoice from './pages/PublicInvoice'
import ClientLayout from './pages/client/ClientLayout'
import ClientHome from './pages/client/Home'
import { OrderList as ClientOrders, OrderDetail as ClientOrder } from './pages/client/Orders'
import ClientMeasure from './pages/client/Measurements'
import ClientPayments from './pages/client/Payments'
import ClientFittings from './pages/client/Fittings'
import ClientGifts from './pages/client/Gifts'
import ClientUpdates from './pages/client/Updates'
import ClientProfile from './pages/client/Profile'
import AdminAuth from './pages/admin/AdminAuth'
import AdminLayout from './pages/admin/AdminLayout'
import Dashboard from './pages/admin/Dashboard'
import Orders from './pages/admin/Orders'
import Customers from './pages/admin/Customers'
import CustomerProfile from './pages/admin/CustomerProfile'
import Schedule from './pages/admin/Schedule'
import Invoices from './pages/admin/Invoices'
import Team from './pages/admin/Team'
import Settings from './pages/admin/Settings'
import Products from './pages/admin/Products'
import Inventory from './pages/admin/Inventory'
import Finance from './pages/admin/Finance'
import Inbox from './pages/admin/Inbox'

export default function App() {
  return (
    <Routes>
      {/* Public site + client area */}
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="shop" element={<Shop />} />
        <Route path="shop/:slug" element={<Product />} />
        <Route path="custom-order" element={<CustomOrder />} />
        <Route path="gift-cards" element={<GiftCards />} />
        <Route path="booking" element={<Booking />} />
        <Route path="contact" element={<Contact />} />
        <Route path="about" element={<About />} />
        <Route path="gallery" element={<Gallery />} />
        <Route path="login" element={<Login />} />
        <Route path="auth/callback" element={<AuthCallback />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="payment/callback" element={<RequireAuth><PaymentCallback /></RequireAuth>} />
      </Route>
      <Route path="dashboard" element={<RequireAuth><ClientLayout /></RequireAuth>}>
        <Route index element={<ClientHome />} />
        <Route path="orders" element={<ClientOrders />} />
        <Route path="orders/:id" element={<ClientOrder />} />
        <Route path="measurements" element={<ClientMeasure />} />
        <Route path="payments" element={<ClientPayments />} />
        <Route path="fittings" element={<ClientFittings />} />
        <Route path="gifts" element={<ClientGifts />} />
        <Route path="updates" element={<ClientUpdates />} />
        <Route path="profile" element={<ClientProfile />} />
      </Route>
      <Route path="invoice/:token" element={<PublicInvoice />} />
      <Route path="receipt/:reference" element={<RequireAuth><Receipt /></RequireAuth>} />

      {/* Studio admin: its own sign-in, sign-up and layout */}
      <Route path="admin/login" element={<AdminAuth mode="login" />} />
      <Route path="admin/signup" element={<AdminAuth mode="signup" />} />
      <Route path="admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
        <Route index element={<Dashboard />} />
        <Route path="orders" element={<Orders />} />
        <Route path="customers" element={<Customers />} />
        <Route path="customers/:id" element={<CustomerProfile />} />
        <Route path="clients" element={<Navigate to="/admin/customers" replace />} />
        <Route path="schedule" element={<Schedule />} />
        <Route path="invoices" element={<Invoices />} />
        <Route path="team" element={<Team />} />
        <Route path="settings" element={<Settings />} />
        <Route path="products" element={<Products />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="tasks" element={<Navigate to="/admin/team" replace />} />
        <Route path="finance" element={<Finance />} />
        <Route path="inbox" element={<Inbox />} />
        <Route path="messages" element={<Navigate to="/admin/inbox" replace />} />
      </Route>
    </Routes>
  )
}
