import { Routes, Route } from 'react-router-dom'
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
import Dashboard from './pages/Dashboard'
import AdminAuth from './pages/admin/AdminAuth'
import AdminLayout from './pages/admin/AdminLayout'
import Overview from './pages/admin/Overview'
import Orders from './pages/admin/Orders'
import Clients from './pages/admin/Clients'
import Products from './pages/admin/Products'
import Inventory from './pages/admin/Inventory'
import Tasks from './pages/admin/Tasks'
import Finance from './pages/admin/Finance'
import Inbox from './pages/admin/Inbox'
import Messages from './pages/admin/Messages'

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
        <Route path="dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
      </Route>
      <Route path="receipt/:reference" element={<RequireAuth><Receipt /></RequireAuth>} />

      {/* Studio admin: its own sign-in, sign-up and layout */}
      <Route path="admin/login" element={<AdminAuth mode="login" />} />
      <Route path="admin/signup" element={<AdminAuth mode="signup" />} />
      <Route path="admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
        <Route index element={<Overview />} />
        <Route path="orders" element={<Orders />} />
        <Route path="clients" element={<Clients />} />
        <Route path="products" element={<Products />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="finance" element={<Finance />} />
        <Route path="inbox" element={<Inbox />} />
        <Route path="messages" element={<Messages />} />
      </Route>
    </Routes>
  )
}
