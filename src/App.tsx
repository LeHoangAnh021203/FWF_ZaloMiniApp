import { Navigate, Route, Routes } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { LuckyWheelPage } from './pages/LuckyWheelPage';
import { MyVouchersPage } from './pages/MyVouchersPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/lucky-wheel" element={<LuckyWheelPage />} />
      <Route path="/my-vouchers" element={<MyVouchersPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
