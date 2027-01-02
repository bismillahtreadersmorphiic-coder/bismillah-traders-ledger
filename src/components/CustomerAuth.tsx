import { useState } from 'react';
import { adminLoginApi } from '../lib/firebase';
import { customerLogin, customerSignup, CustomerSession } from '../lib/customerCloud';

export function CustomerAuth(props: {
  onAdmin: (token: string) => void;
  onCustomer: (s: CustomerSession) => void;
}) {
  const [signup, setSignup] = useState(false);
  const [f, setF] = useState({ name: '', id: '', address: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    const id = f.id.trim();
    const phone = id.replace(/\D/g, '');
    setBusy(true);
    try {
      if (!signup && id.includes('@')) {
        props.onAdmin((await adminLoginApi(id, f.password, 'apk')).token);
        return;
      }
      if (phone.length !== 10) return setError('Enter 10-digit mobile number. / 10 ہندسوں کا نمبر لکھیں');
      if (f.password.length < 6) return setError('Password: 6+ characters. / پاس ورڈ کم از کم 6');
      if (signup && !f.name.trim()) return setError('Enter your name. / نام لکھیں');
      props.onCustomer(signup
        ? await customerSignup(f.name.trim(), phone, f.address.trim(), f.password)
        : await customerLogin(phone, f.password));
    } catch {
      setError('Failed. Check number, password and internet. / دوبارہ کوشش کریں');
    } finally {
      setBusy(false);
    }
  };

  const field = (key: keyof typeof f, label: string, type = 'text') => (
    <input
      type={type}
      placeholder={label}
      value={f[key]}
      onChange={(e) => setF({ ...f, [key]: e.target.value })}
      className="w-full rounded-xl bg-[#0A1F44] border border-white/20 p-3 text-white"
    />
  );

  return (
    <div className="min-h-screen bg-[#0A1F44] text-white flex items-center justify-center p-5">
      <div className="w-full max-w-sm space-y-3 rounded-2xl border border-[#D4AF37]/50 p-6 bg-[#13387A]">
        <h1 className="text-2xl font-bold text-center text-[#F3D27A]">Bismillah Traders</h1>
        {error && <p className="text-sm text-rose-300">{error}</p>}
        {signup && field('name', 'Name | نام')}
        {field('id', 'Mobile number | موبائل نمبر')}
        {signup && field('address', 'Area | علاقہ')}
        {field('password', 'Password | پاس ورڈ', 'password')}
        <button onClick={submit} disabled={busy} className="w-full rounded-xl bg-[#D4AF37] text-[#0A1F44] font-bold p-3">
          {busy ? '...' : signup ? 'Sign Up | اکاؤنٹ بنائیں' : 'Sign In | لاگ اِن'}
        </button>
        <button onClick={() => { setSignup(!signup); setError(''); }} className="w-full text-sm text-[#F3D27A]">
          {signup ? 'Already registered? Sign In' : 'New customer? Sign Up | نیا گاہک'}
        </button>
      </div>
    </div>
  );
}
