import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../../AppContext.jsx';
import { api } from '../../api.js';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

// Load Razorpay Checkout's standard script. Resolves once `window.Razorpay`
// is available. Subsequent calls reuse the same promise so we only load once.
let _rzpLoad;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (_rzpLoad) return _rzpLoad;
  _rzpLoad = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.onload = () => resolve(window.Razorpay);
    s.onerror = () => reject(new Error('Could not load Razorpay'));
    document.head.appendChild(s);
  });
  return _rzpLoad;
}

export default function CheckoutPage() {
  const { signup, establishSession } = useApp();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [orderInfo, setOrderInfo] = useState(null);    // { orderId, amount, keyId, pendingToken, prefill }
  const [bootErr, setBootErr] = useState('');
  const [cancelled, setCancelled] = useState(false);
  const [busy, setBusy] = useState(false);
  const startedRef = useRef(false);

  useEffect(() => {
    if (searchParams.get('cancelled')) setCancelled(true);
  }, [searchParams]);

  const total = (Number(signup.planAmount) || 0) + (signup.number ? Number(signup.numberPrice) || 0 : 0);

  // Boot: load Razorpay, create the Order server-side.
  useEffect(() => {
    if (startedRef.current) return;
    if (!signup.planLabel || !signup.meEmail) return;
    startedRef.current = true;
    (async () => {
      try {
        const cfg = await api('/api/razorpay/config', { auth: false });
        if (!cfg.configured) throw new Error('Razorpay is not configured on the server');
        await loadRazorpay();
        const order = await api('/api/razorpay/order/signup', {
          method: 'POST',
          auth: false,
          body: {
            name: signup.meName, company: signup.meCompany,
            username: signup.meUsername, email: signup.meEmail,
            phone: signup.mePhone, password: signup.mePwd,
            planLabel: signup.planLabel, planAmount: signup.planAmount,
            planMin: signup.planMin, planRate: signup.planRate, planAgents: signup.planAgents,
            planCycle: signup.planCycle || 'monthly',
            number: signup.number, numberLoc: signup.numberLoc, numberPrice: signup.numberPrice,
            voice: signup.voice, language: signup.language || 'en-US',
            agentName: signup.agentName, greeting: signup.greeting,
            prompt: signup.prompt, kbCompany: signup.kbCompany, kbFaqs: signup.kbFaqs,
          },
        });
        setOrderInfo(order);
      } catch (e) {
        setBootErr(e.message || 'Could not start checkout');
        startedRef.current = false;
      }
    })();
  }, [signup]);

  const openCheckout = () => {
    if (!orderInfo || busy) return;
    setBusy(true);
    const rzp = new window.Razorpay({
      key: orderInfo.keyId,
      order_id: orderInfo.orderId,
      amount: orderInfo.amount,
      currency: orderInfo.currency || 'INR',
      name: '9278.io',
      description: `${signup.planLabel} + ${signup.number}`,
      image: '/favicon.png',
      prefill: orderInfo.prefill,
      theme: { color: '#0ea5e9' },
      notes: { plan_label: signup.planLabel, phone_number: signup.number },
      handler: async (resp) => {
        try {
          const verify = await api('/api/razorpay/verify', {
            method: 'POST', auth: false,
            body: {
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
              pendingToken: orderInfo.pendingToken,
            },
          });
          if (verify?.ok && verify.token) {
            establishSession({ token: verify.token, user: verify.user });
            navigate(`/signup/success?payment_id=${resp.razorpay_payment_id}`);
          } else {
            throw new Error('Could not finalize signup');
          }
        } catch (e) {
          setBootErr(e.message || 'Verification failed — your card was charged. Contact support with payment id: ' + resp.razorpay_payment_id);
          setBusy(false);
        }
      },
      modal: {
        ondismiss: () => { setBusy(false); setCancelled(true); },
        escape: true, animation: true,
      },
    });
    rzp.on('payment.failed', (resp) => {
      setBootErr(resp?.error?.description || 'Payment failed');
      setBusy(false);
    });
    rzp.open();
  };

  return (
    <section className="animate-fade-up">
      <div className="mx-auto max-w-5xl px-6 py-8">
        <div className="grid md:grid-cols-2 gap-8 md:gap-12">
          <OrderSummary signup={signup} total={total} />

          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900 mb-2">Pay securely with Razorpay</h2>
            <p className="text-sm text-mute mb-6">UPI · Cards · Net banking · Wallets · EMI</p>

            <div className="mb-6 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm flex items-center justify-between shadow-sm">
              <div>
                <div className="text-mute text-xs">Account (created after payment)</div>
                <div className="font-semibold text-slate-900">{signup.meName || '—'}</div>
                <div className="text-xs text-mute">{signup.meEmail || '—'}</div>
              </div>
              <Link to="/signup/account" className="text-xs font-medium text-sky-600 hover:underline">Edit</Link>
            </div>

            {cancelled && !bootErr && (
              <div className="mb-4 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Previous attempt was cancelled. You can try again — no money was deducted.
              </div>
            )}

            {bootErr && (
              <div className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{bootErr}</div>
            )}

            {!orderInfo ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="animate-pulse space-y-3">
                  <div className="h-4 bg-slate-200 rounded w-32" />
                  <div className="h-10 bg-slate-100 rounded" />
                  <div className="h-10 bg-slate-100 rounded" />
                </div>
                <p className="text-xs text-mute mt-4">{bootErr ? '' : 'Preparing secure payment…'}</p>
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="text-sm text-mute">You'll pay</div>
                  <div className="text-3xl font-extrabold text-slate-900 mt-1">{inr(total)}</div>
                  <div className="text-xs text-mute mt-1">Order ID · <code className="font-mono">{orderInfo.orderId}</code></div>
                </div>

                <button
                  type="button"
                  onClick={openCheckout}
                  className="btn-teal w-full mt-5 py-4 text-base flex items-center justify-center gap-2"
                  disabled={busy}
                >
                  {busy ? 'Opening Razorpay…' : `Pay ${inr(total)} →`}
                </button>
              </>
            )}

            <p className="text-[11px] text-mute text-center pt-3">
              🔒 PCI-DSS · powered by Razorpay · card details never touch our servers
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function OrderSummary({ signup, total }) {
  return (
    <div>
      <Link to="/signup/account" className="text-sm text-mute hover:text-slate-900 mb-6 inline-block">← Back</Link>
      <div className="text-sm text-mute">Subscribe to your plan</div>
      <div className="mt-1">
        <span className="text-5xl font-extrabold text-slate-900">{inr(total)}</span>
        <span className="text-mute ml-2">INR</span>
      </div>
      <div className="text-xs text-mute mt-1">One-time charge · credited to your wallet.</div>

      <div className="mt-8 space-y-5">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-lg bg-sky-100 flex items-center justify-center text-sky-600 text-xl flex-shrink-0">⚡</div>
          <div className="flex-1">
            <div className="font-semibold text-slate-900">{signup.planLabel || 'Plan'} credit</div>
            <div className="text-xs text-mute mt-0.5">
              {signup.planMin} min · {inr(signup.planRate)}/min · {signup.planAgents} agent{signup.planAgents > 1 ? 's' : ''}
            </div>
          </div>
          <div className="font-semibold text-slate-900">{inr(signup.planAmount || 0)}</div>
        </div>
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-lg bg-sky-100 flex items-center justify-center text-sky-600 text-xl flex-shrink-0">📞</div>
          <div className="flex-1">
            <div className="font-semibold text-slate-900">Phone number</div>
            <div className="text-xs text-mute mt-0.5 font-mono">{signup.number || '—'}</div>
          </div>
          <div>
            <span className="font-semibold text-slate-900">{inr(signup.numberPrice || 0)}</span>
            <div className="text-xs text-mute text-right">/mo</div>
          </div>
        </div>
      </div>

      <hr className="my-6 border-slate-200" />
      <div className="space-y-2 text-sm">
        <div className="flex justify-between text-mute"><span>Subtotal</span><span>{inr(total)}</span></div>
        <div className="flex justify-between text-mute"><span>GST</span><span className="text-xs">included at checkout</span></div>
        <div className="flex justify-between text-base font-bold pt-2 text-slate-900"><span>Total due today</span><span className="text-sky-600">{inr(total)}</span></div>
      </div>
    </div>
  );
}
