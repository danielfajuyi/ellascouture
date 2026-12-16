import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import { RequireAuth, RequireAdmin } from './components/Guards'
import Home from './pages/Home'
import Shop from './pages/Shop'
import Product from './pages/Product'
import CustomOrder from './pages/CustomOrder'
import Quote from './pages/Quote'
import Measure from './pages/Measure'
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
import Reviews from './pages/Reviews'
import Review from './pages/Review'
import ClientLayout from './pages/client/ClientLayout'
import ClientHome from './pages/client/Home'
import { OrderList as ClientOrders, OrderDetail as ClientOrder } from './pages/client/Orders'
import ClientMeasure from './pages/client/Measurements'
import ClientPayments from './pages/client/Payments'
import ClientFittings from './pages/client/Fittings'
import ClientGifts from './pages/client/Gifts'
import ClientAgreement from './pages/client/Agreement'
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
import FollowUps from './pages/admin/FollowUps'
import Purchasing from './pages/admin/Purchasing'
import ReviewsAdmin from './pages/admin/Reviews'
import QuotesAdmin from './pages/admin/Quotes'
import LibraryAdmin from './pages/admin/Library'
import AnalyticsAdmin from './pages/admin/Analytics'
import AccountAdmin from './pages/admin/Account'
import AuditLog from './pages/admin/AuditLog'
import Need from './components/Need'

export default function App() {
  return (
    <Routes>
      {/* Public site + client area */}
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="shop" element={<Shop />} />
        <Route path="shop/:slug" element={<Product />} />
        <Route path="custom-order" element={<CustomOrder />} />
        <Route path="quote" element={<Quote />} />
        <Route path="quote/:token" element={<Quote />} />
        <Route path="measure/:token" element={<Measure />} />
        <Route path="gift-cards" element={<GiftCards />} />
        <Route path="booking" element={<Booking />} />
        <Route path="contact" element={<Contact />} />
        <Route path="about" element={<About />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="review/:token" element={<Review />} />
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
        <Route path="agreements/:id" element={<ClientAgreement />} />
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
        <Route index element={<Need perm="dashboard"><Dashboard /></Need>} />
        <Route path="orders" element={<Need perm={['orders', 'orders.assigned']}><Orders /></Need>} />
        <Route path="customers" element={<Need perm="customers"><Customers /></Need>} />
        <Route path="customers/:id" element={<Need perm="customers"><CustomerProfile /></Need>} />
        <Route path="clients" element={<Navigate to="/admin/customers" replace />} />
        <Route path="schedule" element={<Need perm={['schedule', 'schedule.mine']}><Schedule /></Need>} />
        <Route path="followups" element={<Need perm="followups"><FollowUps /></Need>} />
        <Route path="invoices" element={<Need perm="invoices"><Invoices /></Need>} />
        <Route path="team" element={<Need perm={['team.manage', 'tasks.view', 'tasks.mine']}><Team /></Need>} />
        <Route path="settings" element={<Need perm="dashboard"><Settings /></Need>} />
        <Route path="products" element={<Need perm="products.view"><Products /></Need>} />
        <Route path="inventory" element={<Need perm="inventory.view"><Inventory /></Need>} />
        <Route path="finance" element={<Need perm="finance"><Finance /></Need>} />
        <Route path="inbox" element={<Need perm="inbox"><Inbox /></Need>} />
        <Route path="purchasing" element={<Need perm="purchasing"><Purchasing /></Need>} />
        <Route path="reviews" element={<Need perm="reviews"><ReviewsAdmin /></Need>} />
        <Route path="quotes" element={<Need perm={['quotes', 'agreements']}><QuotesAdmin /></Need>} />
        <Route path="library" element={<Need perm="library.view"><LibraryAdmin /></Need>} />
        <Route path="analytics" element={<Need perm="analytics"><AnalyticsAdmin /></Need>} />
        <Route path="account" element={<AccountAdmin />} />
        <Route path="activity" element={<Need perm="audit"><AuditLog /></Need>} />
        <Route path="tasks" element={<Navigate to="/admin/team" replace />} />
        <Route path="messages" element={<Navigate to="/admin/inbox" replace />} />
      </Route>
    </Routes>
  )
}
