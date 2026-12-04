import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Routes,
  Route,
  useNavigate,
  useParams,
  useLocation,
} from "react-router-dom";
import {
  ShoppingBag,
  UserRound,
  Menu,
  X,
  Plus,
  Minus,
  Leaf,
  LogOut,
  Download,
} from "lucide-react";
import { api, login, logout, session, localDemo } from "./api";
import {
  demoCards,
  demoPaymentFields,
  validateDemoPayment,
} from "./utils/demoPayment";
import {
  getCartFromLocalStorage,
  saveCartToLocalStorage,
} from "./utils/cartStorage";
import "./style.css";
import "./payment.css";

const money = (n) =>
  new Intl.NumberFormat("fr-MA", { style: "currency", currency: "MAD" }).format(
    n,
  );
const categories = [
  "Tous",
  "Huiles",
  "Visage",
  "Corps",
  "Bain",
  "Cheveux",
  "Coffrets",
];
const status = {
  payee: "Payée",
  en_attente_paiement: "À payer",
  reservation_en_cours: "Réservation en cours",
  paiement_en_cours: "Paiement à reprendre",
  echec_paiement: "Paiement refusé",
  en_preparation: "En préparation",
  expediee: "Expédiée",
  livree: "Livrée",
};
const emptyProduct = {
  nom: "",
  description: "",
  ingredients: "",
  categorie: "Visage",
  format: "50 ml",
  prix: 50,
  imageUrl: "/images/produits/huile-argan.png",
};
const AppContext = React.createContext();
const useApp = () => React.useContext(AppContext);
function useData(load, dependencies = []) {
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    Promise.resolve()
      .then(load)
      .then((value) => {
        if (active) setData(value);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [...dependencies, revision]);
  return { data, error, reload: () => setRevision((v) => v + 1) };
}
function Feedback({ error }) {
  return error ? (
    <p className="feedback" role="alert">
      {error}
    </p>
  ) : null;
}
function Loading() {
  return (
    <p className="loading" role="status">
      Chargement…
    </p>
  );
}
function Header() {
  const { cart, user, setUser } = useApp(),
    [open, setOpen] = useState(false);
  const count = cart.reduce((n, p) => n + p.quantity, 0);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  return (
    <>
      <div className="topline">
        Coopérative marocaine · Cosmétiques à l’argan et ingrédients bio
      </div>
      <header className="header">
        <Link to="/" className="brand" aria-label="Tiziri Argan, accueil">
          <span className="brand-symbol">✳</span>
          <span>
            TIZIRI ARGAN<small>LA BEAUTÉ, À SA SOURCE</small>
          </span>
        </Link>
        <nav
          aria-label="Navigation principale"
          className={open ? "nav open" : "nav"}
        >
          <NavLink to="/" end>
            Accueil
          </NavLink>
          <NavLink to="/catalogue">Nos soins</NavLink>
          <Link to="/#cooperative">La coopérative</Link>
          {user && (
            <NavLink
              to={
                user.role === "gestionnaire"
                  ? "/gestion/produits"
                  : "/commandes"
              }
            >
              Mon espace
            </NavLink>
          )}
        </nav>
        <div className="header-actions">
          {user && (
            <span className="account-label">
              {user.role === "gestionnaire" ? "Gestionnaire" : user.nom}
            </span>
          )}
          <Link
            to="/connexion"
            aria-label="Mon compte"
            title={user ? user.nom : "Se connecter"}
          >
            <UserRound size={21} />
          </Link>
          {user?.role !== "gestionnaire" && (
            <Link
              to="/panier"
              className="bag"
              aria-label={`Panier, ${count} article(s)`}
            >
              <ShoppingBag size={21} />
              {count > 0 && <span>{count}</span>}
            </Link>
          )}
          {user && (
            <button
              className="icon-button"
              aria-label="Se déconnecter"
              onClick={async () => {
                await logout();
                setUser(null);
              }}
            >
              <LogOut size={19} />
            </button>
          )}
          <button
            className="icon-button mobile-menu"
            aria-label="Ouvrir le menu"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </header>
    </>
  );
}
function ProductCard({ product }) {
  const { add, user } = useApp();
  return (
    <article className="product-card">
      <Link to={`/produit/${product.id}`} className="product-image">
        <img src={product.imageUrl} alt={product.nom} loading="lazy" />
      </Link>
      <div className="product-meta">
        <span>{product.categorie}</span>
        <span>{product.format}</span>
      </div>
      <Link to={`/produit/${product.id}`} className="product-name">
        {product.nom}
      </Link>
      <div className="product-bottom">
        <span>{money(product.prix)}</span>
        {user?.role === "client" ? (
          <button
            className="add-circle"
            aria-label={`Ajouter ${product.nom} au panier`}
            onClick={() => {
              add(product);
            }}
          >
            <Plus size={19} />
          </button>
        ) : (
          !user && (
            <Link className="text-button" to="/connexion">
              Se connecter pour acheter
            </Link>
          )
        )}
      </div>
    </article>
  );
}
function Home() {
  const { data, error } = useData(() =>
    Promise.all([
      api("produits", "/api/produits"),
      api("produits", "/api/cooperative"),
    ]),
  );
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">LE SOIN, TOUT SIMPLEMENT</p>
          <h1>
            Le précieux de l’argan.
            <br />
            <em>La douceur du naturel.</em>
          </h1>
          <p>
            Des huiles, des textures et des gestes inspirés du savoir-faire
            marocain. Découvrez l’univers de notre coopérative.
          </p>
          <Link className="button" to="/catalogue">
            Découvrir nos soins
          </Link>
          <div className="hero-note">
            <Leaf size={19} />
            <span>Des rituels inspirés de la nature</span>
          </div>
        </div>
        <div className="hero-photo">
          <img
            src="/images/produits/huile-argan.png"
            alt="Flacon Tiziri Argan, huile d’argan 50 ml, entouré de fruits d’argan"
            fetchPriority="high"
          />
          <span className="photo-caption">NOTRE ESSENTIEL · HUILE D’ARGAN</span>
        </div>
      </section>
      <div className="values-strip">
        <span>Savoir-faire marocain</span>
        <span>Des soins pour chaque rituel</span>
        <span>Une seule coopérative, une même attention</span>
      </div>
      <section className="section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">VOS PREMIERS RITUELS</p>
            <h2>Les essentiels Tiziri</h2>
          </div>
          <Link to="/catalogue" className="text-link">
            Voir les 15 soins
          </Link>
        </div>
        <Feedback error={error} />
        {!data && !error ? (
          <Loading />
        ) : (
          <div className="product-grid">
            {data?.[0]
              .filter((p) =>
                [
                  "huile-argan",
                  "creme-visage",
                  "savon-argan",
                  "masque-cheveux",
                ].includes(p.slug),
              )
              .map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
          </div>
        )}
      </section>
      <section className="story" id="cooperative">
        <div className="story-image">
          <img
            src="/images/produits/coffret-decouverte.png"
            alt="Coffret découverte des soins Tiziri Argan"
            loading="lazy"
          />
        </div>
        <div className="story-copy">
          <p className="eyebrow">NOTRE COOPÉRATIVE</p>
          <h2>
            Une histoire de terre,
            <br />
            <em>de gestes et de soin.</em>
          </h2>
          <p>
            {data?.[1].presentation ||
              "Une coopérative marocaine dédiée aux soins cosmétiques à l’argan et aux ingrédients bio."}
          </p>
          <p>{data?.[1].histoire}</p>
          <Link className="button outline" to="/catalogue">
            Explorer la collection
          </Link>
        </div>
      </section>
    </>
  );
}
function Catalogue() {
  const [category, setCategory] = useState("Tous"),
    [search, setSearch] = useState("");
  const { data, error } = useData(() => api("produits", "/api/produits"));
  const filtered = data?.filter(
    (p) =>
      (category === "Tous" || p.categorie === category) &&
      p.nom.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")),
  );
  return (
    <section className="section">
      <p className="eyebrow">LA COLLECTION</p>
      <h1>
        À chaque geste, <em>son soin.</em>
      </h1>
      <p className="intro">
        Quinze soins et rituels à découvrir, du visage aux cheveux.
      </p>
      <div className="catalogue-toolbar">
        <div className="filters">
          {categories.map((c) => (
            <button
              key={c}
              className={c === category ? "selected" : ""}
              aria-pressed={c === category}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
        <label className="search-label">
          <span className="sr-only">Rechercher un soin</span>
          <input
            placeholder="Rechercher un soin"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      <Feedback error={error} />
      {!data && !error ? (
        <Loading />
      ) : (
        <>
          <p className="result-count">{filtered?.length || 0} soin(s)</p>
          <div className="product-grid">
            {filtered?.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
          {filtered?.length === 0 && (
            <p>Aucun soin ne correspond à votre recherche.</p>
          )}
        </>
      )}
    </section>
  );
}
function Detail() {
  const { id } = useParams(),
    { add, user } = useApp(),
    [quantity, setQuantity] = useState(1);
  const { data, error } = useData(
    () =>
      Promise.all([
        api("produits", `/api/produits/${id}`),
        api("stock", `/api/stock/${id}`).catch(() => null),
      ]),
    [id],
  );
  if (error)
    return (
      <section className="section">
        <Feedback error={error} />
      </section>
    );
  if (!data) return <Loading />;
  const [p, stock] = data;
  return (
    <section className="section">
      <Link to="/catalogue" className="text-link">
        Tous les soins
      </Link>
      <div className="detail">
        <img src={p.imageUrl} alt={p.nom} />
        <div>
          <p className="eyebrow">
            {p.categorie} · {p.format}
          </p>
          <h1>{p.nom}</h1>
          <p className="detail-price">{money(p.prix)}</p>
          <p>{p.description}</p>
          <p>
            {stock
              ? `${stock.quantite} unité(s) disponible(s)`
              : "Disponibilité vérifiée à la commande."}
          </p>
          {user?.role === "client" && (
            <div className="quantity">
              <button
                aria-label="Diminuer la quantité"
                onClick={() => setQuantity((v) => Math.max(1, v - 1))}
              >
                <Minus size={16} />
              </button>
              <span>{quantity}</span>
              <button
                aria-label="Augmenter la quantité"
                onClick={() => setQuantity((v) => Math.min(1000, v + 1))}
              >
                <Plus size={16} />
              </button>
            </div>
          )}
          {user?.role === "client" ? (
            <button
              className="button"
              disabled={stock?.quantite === 0}
              onClick={() => {
                add(p, quantity);
              }}
            >
              Ajouter au panier
            </button>
          ) : !user ? (
            <Link className="button" to="/connexion">
              Se connecter pour acheter
            </Link>
          ) : (
            <Link className="button outline" to="/gestion/produits">
              Gérer mes produits
            </Link>
          )}
          <details open>
            <summary>Ingrédients proposés</summary>
            <p>{p.ingredients}</p>
            <small>
              Composition de démonstration à valider par la coopérative.
            </small>
          </details>
        </div>
      </div>
    </section>
  );
}
function PaymentForm({ onPay, busy, initialMode = "carte_test", lockedMode }) {
  const [mode, setMode] = useState(lockedMode || initialMode);
  const [fields, setFields] = useState({
    titulaire: "",
    numero: "",
    expiration: "",
    cryptogramme: "",
  });
  const [error, setError] = useState("");
  function submit(event) {
    event.preventDefault();
    const message = validateDemoPayment(fields, mode);
    setError(message);
    if (!message) onPay(mode);
  }
  return (
    <form className="payment-form" onSubmit={submit} autoComplete="off">
      <h2>Paiement de démonstration</h2>
      <p>
        Remplissez le formulaire avec les données fictives proposées, puis
        choisissez le résultat à simuler.
      </p>
      <fieldset disabled={busy}>
        <legend>Données de test</legend>
        <div className="payment-grid">
          <label className="field">
            Nom fictif du titulaire
            <input
              required
              maxLength={100}
              value={fields.titulaire}
              onChange={(e) =>
                setFields({ ...fields, titulaire: e.target.value })
              }
              placeholder="Client de démonstration"
            />
          </label>
          <label className="field">
            Numéro de carte fictif
            <input
              required
              inputMode="numeric"
              maxLength={23}
              value={fields.numero}
              onChange={(e) => setFields({ ...fields, numero: e.target.value })}
              placeholder={demoCards[mode]}
            />
          </label>
          <label className="field">
            Date de test (MM/AA)
            <input
              required
              inputMode="numeric"
              maxLength={5}
              pattern="[0-9]{2}/[0-9]{2}"
              value={fields.expiration}
              onChange={(e) =>
                setFields({ ...fields, expiration: e.target.value })
              }
              placeholder={demoPaymentFields(mode).expiration}
            />
          </label>
          <label className="field">
            Code de sécurité fictif
            <input
              required
              inputMode="numeric"
              maxLength={3}
              value={fields.cryptogramme}
              onChange={(e) =>
                setFields({ ...fields, cryptogramme: e.target.value })
              }
              placeholder="123"
            />
          </label>
        </div>
        <label className="field">
          Résultat à simuler
          <select
            value={mode}
            disabled={Boolean(lockedMode)}
            onChange={(e) => {
              setMode(e.target.value);
              setFields((f) => ({
                ...f,
                numero: f.numero ? demoCards[e.target.value] : "",
              }));
              setError("");
            }}
          >
            <option value="carte_test">Paiement accepté</option>
            <option value="carte_refusee_test">Paiement refusé</option>
          </select>
        </label>
        {lockedMode && (
          <p>Cette commande conserve le scénario de sa première tentative.</p>
        )}
        <p className="demo-card-help">
          Carte fictive {demoCards[mode]} · Code 123 · Date future au format
          MM/AA.
        </p>
        <button
          className="text-button"
          type="button"
          onClick={() => {
            setFields(demoPaymentFields(mode));
            setError("");
          }}
        >
          Préremplir les données fictives
        </button>
        <p className="payment-note">
          Utilisez uniquement ces données de démonstration. Le formulaire reste
          dans cette page et seul le scénario est transmis au service de
          paiement.
        </p>
        <Feedback error={error} />
        <button className="button" type="submit">
          {busy ? "Traitement en cours…" : "Payer en simulation"}
        </button>
      </fieldset>
    </form>
  );
}
function Cart() {
  const { cart, setCart, user, notify } = useApp(),
    nav = useNavigate(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const total =
    cart.reduce((sum, p) => sum + Math.round(p.prix * 100) * p.quantity, 0) /
    100;
  async function checkout(mode) {
    setError("");
    setBusy(true);
    try {
      const signature = JSON.stringify(
        cart
          .map((p) => ({ produitId: p.id, quantite: p.quantity }))
          .sort((a, b) => a.produitId.localeCompare(b.produitId)),
      );
      let pending;
      try {
        pending = JSON.parse(
          sessionStorage.getItem(`tiziri.pending.v3:${user.id}`),
        );
      } catch {}
      if (
        !pending ||
        pending.signature !== signature ||
        pending.user !== user.id
      )
        pending = { id: crypto.randomUUID(), signature, user: user.id };
      sessionStorage.setItem(
        `tiziri.pending.v3:${user.id}`,
        JSON.stringify(pending),
      );
      const order = await api("commandes", "/api/commandes", {
        method: "POST",
        headers: { "Idempotency-Key": pending.id },
        body: { lignes: JSON.parse(signature) },
      });
      // La commande existe désormais, la reprise se fait depuis son écran de suivi.
      setCart([]);
      sessionStorage.removeItem(`tiziri.pending.v3:${user.id}`);
      try {
        await api("commandes", `/api/commandes/${order.id}/payer`, {
          method: "POST",
          body: { mode },
        });
        notify("Votre paiement simulé a été accepté.");
      } catch (e) {
        notify(e.message);
      }
      nav("/commandes");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="section narrow">
      <p className="eyebrow">VOTRE SÉLECTION</p>
      <h1>Mon panier</h1>
      {cart.length === 0 ? (
        <div className="empty">
          <ShoppingBag size={36} />
          <p>Votre panier attend ses premiers soins.</p>
          <Link className="button" to="/catalogue">
            Découvrir les soins
          </Link>
        </div>
      ) : (
        <>
          <div className="cart-list">
            {cart.map((p) => (
              <div className="cart-row" key={p.id}>
                <img src={p.imageUrl} alt="" />
                <div>
                  <Link to={`/produit/${p.id}`}>{p.nom}</Link>
                  <small>
                    {p.format} · {money(p.prix)}
                  </small>
                </div>
                <label>
                  Quantité
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    value={p.quantity}
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      if (Number.isInteger(value) && value > 0 && value <= 1000)
                        setCart((items) =>
                          items.map((i) =>
                            i.id === p.id ? { ...i, quantity: value } : i,
                          ),
                        );
                    }}
                  />
                </label>
                <button
                  className="icon-button"
                  aria-label={`Retirer ${p.nom}`}
                  onClick={() =>
                    setCart((items) => items.filter((i) => i.id !== p.id))
                  }
                >
                  <X size={18} />
                </button>
              </div>
            ))}
          </div>
          <div className="cart-total">
            <span>Total indicatif</span>
            <strong>{money(total)}</strong>
          </div>
          <p>
            Le total est recalculé par le service Commandes à partir des prix du
            catalogue.
          </p>
          <Feedback error={error} />
          <PaymentForm onPay={checkout} busy={busy} />
        </>
      )}
    </section>
  );
}
function Connection() {
  const { user, setUser } = useApp(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    nav = useNavigate();
  async function connect(account) {
    setBusy(true);
    setError("");
    try {
      const data = await login(account);
      setUser(data);
      nav(data.role === "gestionnaire" ? "/gestion/produits" : "/catalogue");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="section login">
      <p className="eyebrow">BIENVENUE CHEZ TIZIRI</p>
      <h1>Votre espace</h1>
      {user ? (
        <>
          <p>Vous êtes connecté en tant que {user.nom}.</p>
          <Link
            className="button"
            to={
              user.role === "gestionnaire" ? "/gestion/produits" : "/commandes"
            }
          >
            Ouvrir mon espace
          </Link>
        </>
      ) : (
        <>
          <p>
            {localDemo
              ? "Choisissez votre profil avant de remplir le panier. Les deux comptes clients ont chacun leur panier, leurs commandes et leurs paiements. Le gestionnaire représente la coopérative."
              : "Connectez-vous avec votre compte Microsoft."}
          </p>
          <div className="login-options">
            {localDemo ? (
              ["client", "client2", "gestionnaire"].map((c) => (
                <button
                  key={c}
                  disabled={busy}
                  className="button outline"
                  onClick={() => connect(c)}
                >
                  {c === "client2"
                    ? "Deuxième client"
                    : c === "client"
                      ? "Espace client"
                      : "Espace gestionnaire"}
                </button>
              ))
            ) : (
              <button
                className="button"
                disabled={busy}
                onClick={() => connect()}
              >
                Connexion Microsoft
              </button>
            )}
          </div>
        </>
      )}
      <Feedback error={error} />
    </section>
  );
}
function Guard({ role, children }) {
  const { user } = useApp();
  if (!user)
    return (
      <section className="section">
        <h1>Connectez-vous</h1>
        <Link className="button" to="/connexion">
          Ouvrir une session
        </Link>
      </section>
    );
  if (user.role !== role)
    return (
      <section className="section">
        <h1>Accès réservé</h1>
        <p>Cette page est réservée au rôle {role}.</p>
      </section>
    );
  return children;
}
function AccountNav({ manager = false }) {
  return (
    <nav className="account-nav" aria-label="Navigation de votre espace">
      {(manager
        ? [
            ["/gestion/produits", "Produits"],
            ["/gestion/stock", "Mon stock"],
            ["/gestion/alertes", "Alertes de stock"],
            ["/gestion/commandes", "Commandes reçues"],
            ["/gestion/cooperative", "La coopérative"],
          ]
        : [
            ["/commandes", "Mes commandes"],
            ["/paiements", "Paiements et reçus"],
          ]
      ).map(([to, title]) => (
        <NavLink key={to} to={to}>
          {title}
        </NavLink>
      ))}
    </nav>
  );
}
function Orders({ manager = false }) {
  const { data, error, reload } = useData(() =>
    api("commandes", manager ? "/api/commandes/recues" : "/api/commandes/mes"),
  );
  const [failure, setFailure] = useState(""),
    [busy, setBusy] = useState(""),
    [payingOrder, setPayingOrder] = useState(null);
  async function action(o, path, body) {
    setBusy(o.id);
    setFailure("");
    try {
      await api("commandes", `/api/commandes/${o.id}/${path}`, {
        method: path === "payer" ? "POST" : "PATCH",
        body,
      });
    } catch (e) {
      setFailure(e.message);
    } finally {
      setBusy("");
      reload();
    }
  }
  return (
    <section className="section">
      <AccountNav manager={manager} />
      <h1>{manager ? "Commandes reçues" : "Mes commandes"}</h1>
      <Feedback error={error || failure} />
      {!data && !error && <Loading />}
      {data?.length === 0 && <p>Aucune commande pour le moment.</p>}
      <div className="record-list">
        {data?.map((o) => (
          <article className="record" key={o.id}>
            <div className="record-heading">
              <h2>Commande {o.id.slice(0, 8)}</h2>
              <span className="status">{status[o.statut] || o.statut}</span>
            </div>
            <p>
              {new Date(o.creeLe).toLocaleString("fr-FR")} · {money(o.montant)}
            </p>
            <ul>
              {o.lignes.map((l) => (
                <li key={l.produitId}>
                  {l.nom} × {l.quantite}
                </li>
              ))}
            </ul>
            {!manager &&
              ["en_attente_paiement", "paiement_en_cours"].includes(
                o.statut,
              ) && (
                <button
                  className="button"
                  disabled={busy === o.id}
                  onClick={() => setPayingOrder(o.id)}
                >
                  Reprendre le paiement simulé
                </button>
              )}
            {!manager &&
              payingOrder === o.id &&
              ["en_attente_paiement", "paiement_en_cours"].includes(
                o.statut,
              ) && (
                <div className="resume-payment">
                  <PaymentForm
                    lockedMode={o.mode}
                    busy={busy === o.id}
                    onPay={async (mode) => {
                      await action(o, "payer", { mode });
                      setPayingOrder(null);
                    }}
                  />
                  <button
                    className="text-button"
                    disabled={busy === o.id}
                    onClick={() => setPayingOrder(null)}
                  >
                    Fermer le formulaire
                  </button>
                </div>
              )}
            {!manager && o.statut === "reservation_en_cours" && (
              <button
                className="button outline"
                disabled={busy === o.id}
                onClick={async () => {
                  setBusy(o.id);
                  try {
                    await api("commandes", "/api/commandes", {
                      method: "POST",
                      headers: { "Idempotency-Key": o.id },
                      body: { lignes: o.demande },
                    });
                    reload();
                  } catch (e) {
                    setFailure(e.message);
                  } finally {
                    setBusy("");
                  }
                }}
              >
                Reprendre la réservation
              </button>
            )}
            {manager &&
              {
                payee: "en_preparation",
                en_preparation: "expediee",
                expediee: "livree",
              }[o.statut] && (
                <button
                  className="button outline"
                  disabled={busy === o.id}
                  onClick={() =>
                    action(o, "statut", {
                      statut: {
                        payee: "en_preparation",
                        en_preparation: "expediee",
                        expediee: "livree",
                      }[o.statut],
                    })
                  }
                >
                  Passer à «{" "}
                  {
                    status[
                      {
                        payee: "en_preparation",
                        en_preparation: "expediee",
                        expediee: "livree",
                      }[o.statut]
                    ]
                  }{" "}
                  »
                </button>
              )}
          </article>
        ))}
      </div>
    </section>
  );
}
function Payments() {
  const { data, error } = useData(() => api("paiement", "/api/paiements/mes")),
    [receipt, setReceipt] = useState(null),
    [failure, setFailure] = useState("");
  async function show(id) {
    setFailure("");
    try {
      setReceipt(await api("paiement", `/api/paiements/${id}/recu`));
    } catch (e) {
      setFailure(e.message);
    }
  }
  function download() {
    const blob = new Blob([JSON.stringify(receipt, null, 2)], {
        type: "application/json",
      }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `${receipt.numeroRecu}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section className="section">
      <AccountNav />
      <h1>Mes paiements et reçus</h1>
      <Feedback error={error || failure} />
      {!data && !error && <Loading />}
      {data?.length === 0 && <p>Aucun paiement pour le moment.</p>}
      <div className="record-list">
        {data?.map((p) => (
          <article className="record" key={p.id}>
            <div className="record-heading">
              <h2>{money(p.montant)}</h2>
              <span className="status">
                {p.statut === "accepte" ? "Accepté" : "Refusé"}
              </span>
            </div>
            <p>
              Commande {p.commandeId.slice(0, 8)} ·{" "}
              {new Date(p.creeLe).toLocaleString("fr-FR")}
            </p>
            {p.statut === "accepte" && (
              <button className="button outline" onClick={() => show(p.id)}>
                Voir le reçu
              </button>
            )}
          </article>
        ))}
      </div>
      {receipt && (
        <div className="modal-backdrop">
          <section
            className="receipt"
            role="dialog"
            aria-modal="true"
            aria-labelledby="receipt-title"
          >
            <button
              className="close icon-button"
              autoFocus
              aria-label="Fermer le reçu"
              onClick={() => setReceipt(null)}
            >
              <X />
            </button>
            <p className="eyebrow">TIZIRI ARGAN</p>
            <h2 id="receipt-title">Reçu de paiement</h2>
            <p>{receipt.numeroRecu}</p>
            <strong>{money(receipt.montant)}</strong>
            <p>{new Date(receipt.date).toLocaleString("fr-FR")}</p>
            <p>{receipt.mention}</p>
            <button className="button" onClick={download}>
              <Download size={16} />
              Télécharger le reçu JSON
            </button>
          </section>
        </div>
      )}
    </section>
  );
}
function ManageProducts() {
  const { data, error, reload } = useData(() =>
      api("produits", "/api/produits?tous=true"),
    ),
    [editing, setEditing] = useState(null),
    [form, setForm] = useState(emptyProduct),
    [failure, setFailure] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setFailure("");
    try {
      await api(
        "produits",
        editing === "new" ? "/api/produits" : `/api/produits/${editing}`,
        { method: editing === "new" ? "POST" : "PUT", body: form },
      );
      setEditing(null);
      reload();
    } catch (e) {
      setFailure(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function deactivate(id) {
    setFailure("");
    try {
      await api("produits", `/api/produits/${id}/desactiver`, {
        method: "PATCH",
      });
      reload();
    } catch (e) {
      setFailure(e.message);
    }
  }
  return (
    <section className="section">
      <AccountNav manager />
      <div className="section-heading">
        <h1>Gestion des produits</h1>
        <button
          className="button"
          onClick={() => {
            setEditing("new");
            setForm({ ...emptyProduct });
          }}
        >
          Ajouter un produit
        </button>
      </div>
      <Feedback error={error || failure} />
      {editing && (
        <form className="edit-form" onSubmit={save}>
          <h2>{editing === "new" ? "Nouveau soin" : "Modifier le soin"}</h2>
          {["nom", "description", "ingredients", "format", "imageUrl"].map(
            (field) => (
              <label className="field" key={field}>
                {
                  {
                    nom: "Nom",
                    description: "Description",
                    ingredients: "Ingrédients proposés",
                    format: "Format",
                    imageUrl: "Adresse de la photo",
                  }[field]
                }
                <input
                  required
                  value={form[field]}
                  onChange={(e) =>
                    setForm({ ...form, [field]: e.target.value })
                  }
                />
              </label>
            ),
          )}
          <label className="field">
            Catégorie
            <select
              value={form.categorie}
              onChange={(e) => setForm({ ...form, categorie: e.target.value })}
            >
              {categories.slice(1).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Prix en MAD
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={form.prix}
              onChange={(e) =>
                setForm({ ...form, prix: Number(e.target.value) })
              }
            />
          </label>
          <div className="actions">
            <button className="button" disabled={busy}>
              Enregistrer
            </button>
            <button
              className="button outline"
              type="button"
              onClick={() => setEditing(null)}
            >
              Annuler
            </button>
          </div>
        </form>
      )}
      {!data && !error && <Loading />}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Produit</th>
              <th>Prix</th>
              <th>Publication</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="table-product">
                    <img src={p.imageUrl} alt="" />
                    {p.nom}
                  </div>
                </td>
                <td>{money(p.prix)}</td>
                <td>{p.actif ? "Actif" : "Désactivé"}</td>
                <td>
                  <div className="actions">
                    <button
                      onClick={() => {
                        setEditing(p.id);
                        setForm({ ...p });
                      }}
                      className="text-button"
                    >
                      Modifier
                    </button>
                    {p.actif && (
                      <button
                        className="text-button"
                        onClick={() => deactivate(p.id)}
                      >
                        Désactiver
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
function StockRow({ stock, onSave }) {
  const [q, setQ] = useState(stock.quantite),
    [threshold, setThreshold] = useState(stock.seuil);
  useEffect(() => {
    setQ(stock.quantite);
    setThreshold(stock.seuil);
  }, [stock.quantite, stock.seuil]);
  return (
    <tr>
      <td>{stock.nom}</td>
      <td>
        <input
          aria-label={`Quantité disponible de ${stock.nom}`}
          type="number"
          min="0"
          max="100000"
          value={q}
          onChange={(e) => setQ(Number(e.target.value))}
        />
      </td>
      <td>
        <input
          aria-label={`Seuil de ${stock.nom}`}
          type="number"
          min="0"
          max="100000"
          value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
        />
      </td>
      <td>
        <button
          className="text-button"
          onClick={() => onSave(stock, { quantite: q, seuil: threshold })}
        >
          Enregistrer
        </button>
      </td>
    </tr>
  );
}
function ManageStock() {
  const { data, error, reload } = useData(() =>
      Promise.all([
        api("stock", "/api/stock"),
        api("produits", "/api/produits?tous=true"),
      ]),
    ),
    [failure, setFailure] = useState(""),
    { notify } = useApp();
  async function save(stock, values) {
    try {
      await api("stock", `/api/stock/${stock.produitId}`, {
        method: "PUT",
        body: { ...values, nom: stock.nom },
      });
      notify("Stock enregistré.");
      reload();
    } catch (e) {
      setFailure(e.message);
    }
  }
  const stocks = data?.[0] || [],
    missing =
      data?.[1].filter((p) => !stocks.some((s) => s.produitId === p.id)) || [];
  return (
    <section className="section">
      <AccountNav manager />
      <h1>Mon stock</h1>
      <p>
        La quantité disponible tient compte des réservations en cours. Indiquez
        le total d’unités encore disponibles à vendre, puis cliquez sur
        Enregistrer pour cette ligne.
      </p>
      <p>
        Exemple : 7 flacons disponibles et 10 nouveaux flacons reçus → saisissez
        17. Avec un seuil de 5, une alerte apparaît dès qu’il reste 5 unités ou
        moins.
      </p>
      <Feedback error={error || failure} />
      {!data && !error && <Loading />}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Produit</th>
              <th>Disponible à vendre (unités)</th>
              <th>Seuil d’alerte</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {stocks.map((s) => (
              <StockRow key={s.produitId} stock={s} onSave={save} />
            ))}
            {missing.map((p) => (
              <StockRow
                key={p.id}
                stock={{ produitId: p.id, nom: p.nom, quantite: 0, seuil: 5 }}
                onSave={save}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
function Alerts() {
  const { data, error, reload } = useData(() =>
      api("stock", "/api/stock/alertes"),
    ),
    [failure, setFailure] = useState("");
  return (
    <section className="section">
      <AccountNav manager />
      <h1>Alertes de stock</h1>
      <Feedback error={error || failure} />
      {!data && !error && <Loading />}
      {data?.length === 0 && (
        <p>Aucune alerte. Les produits au seuil apparaîtront ici.</p>
      )}
      <div className="record-list">
        {data?.map((a) => (
          <article className="record" key={a.id}>
            <h2>{a.nom}</h2>
            <p>
              {a.quantiteRestante} unité(s) disponible(s) · Seuil {a.seuil}
            </p>
            <p>{a.lue ? "Alerte lue" : "À consulter"}</p>
            {!a.lue && (
              <button
                className="button outline"
                onClick={async () => {
                  try {
                    await api("stock", `/api/stock/alertes/${a.id}`, {
                      method: "PATCH",
                    });
                    reload();
                  } catch (e) {
                    setFailure(e.message);
                  }
                }}
              >
                Marquer comme lue
              </button>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
function Cooperative() {
  const { data, error, reload } = useData(() =>
      api("produits", "/api/cooperative"),
    ),
    [form, setForm] = useState(null),
    [failure, setFailure] = useState(""),
    { notify } = useApp();
  useEffect(() => {
    if (data) setForm(data);
  }, [data]);
  return (
    <section className="section narrow">
      <AccountNav manager />
      <h1>Présentation de la coopérative</h1>
      <Feedback error={error || failure} />
      {form ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("produits", "/api/cooperative", {
                method: "PUT",
                body: form,
              });
              notify("Présentation enregistrée.");
              reload();
            } catch (e) {
              setFailure(e.message);
            }
          }}
        >
          {["presentation", "histoire", "contact"].map((f) => (
            <label className="field" key={f}>
              {
                {
                  presentation: "Présentation",
                  histoire: "Notre histoire",
                  contact: "Contact",
                }[f]
              }
              <textarea
                required
                maxLength="3000"
                value={form[f]}
                onChange={(e) => setForm({ ...form, [f]: e.target.value })}
              />
            </label>
          ))}
          <button className="button">Enregistrer</button>
        </form>
      ) : (
        <Loading />
      )}
    </section>
  );
}
function AppSession({ user, setUser }) {
  const owner = user?.role === "client" ? user.id : null;
  const nav = useNavigate();
  const [cart, setCart] = useState(() => getCartFromLocalStorage(owner)),
    [notice, setNotice] = useState("");
  useEffect(() => saveCartToLocalStorage(owner, cart), [owner, cart]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  function add(p, q = 1) {
    if (!user) {
      nav("/connexion");
      return;
    }
    if (user.role !== "client") {
      setNotice("Connectez-vous avec un compte client pour acheter.");
      return;
    }
    setCart((items) => {
      const old = items.find((i) => i.id === p.id);
      return old
        ? items.map((i) =>
            i.id === p.id
              ? { ...i, quantity: Math.min(1000, i.quantity + q) }
              : i,
          )
        : [...items, { ...p, quantity: q }];
    });
    setNotice("Produit ajouté au panier.");
  }
  return (
    <AppContext.Provider
      value={{ user, setUser, cart, setCart, add, notify: setNotice }}
    >
      <Header />
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button
            className="icon-button"
            aria-label="Fermer le message"
            onClick={() => setNotice("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/catalogue" element={<Catalogue />} />
          <Route path="/produit/:id" element={<Detail />} />
          <Route
            path="/panier"
            element={
              <Guard role="client">
                <Cart />
              </Guard>
            }
          />
          <Route path="/connexion" element={<Connection />} />
          <Route
            path="/commandes"
            element={
              <Guard role="client">
                <Orders />
              </Guard>
            }
          />
          <Route
            path="/paiements"
            element={
              <Guard role="client">
                <Payments />
              </Guard>
            }
          />
          <Route
            path="/gestion/produits"
            element={
              <Guard role="gestionnaire">
                <ManageProducts />
              </Guard>
            }
          />
          <Route
            path="/gestion/stock"
            element={
              <Guard role="gestionnaire">
                <ManageStock />
              </Guard>
            }
          />
          <Route
            path="/gestion/alertes"
            element={
              <Guard role="gestionnaire">
                <Alerts />
              </Guard>
            }
          />
          <Route
            path="/gestion/commandes"
            element={
              <Guard role="gestionnaire">
                <Orders manager />
              </Guard>
            }
          />
          <Route
            path="/gestion/cooperative"
            element={
              <Guard role="gestionnaire">
                <Cooperative />
              </Guard>
            }
          />
          <Route
            path="*"
            element={
              <section className="section">
                <h1>Page introuvable</h1>
                <Link to="/">Retour à l’accueil</Link>
              </section>
            }
          />
        </Routes>
      </main>
      <footer>
        <Link className="footer-brand" to="/">
          TIZIRI ARGAN
        </Link>
        <p>Des soins inspirés du savoir-faire marocain.</p>
        <div className="footer-links">
          <Link to="/catalogue">Nos soins</Link>
          <Link to="/connexion">Mon espace</Link>
          <Link to="/#cooperative">La coopérative</Link>
        </div>
        <small>
          CoopCloud Maroc · Démonstration pédagogique. Visuels générés, prix et
          compositions à valider. Paiements simulés.
        </small>
      </footer>
    </AppContext.Provider>
  );
}
function App() {
  const [user, setUser] = useState(session);
  return (
    <AppSession
      key={user ? `${user.id}:${user.role}` : "visiteur"}
      user={user}
      setUser={setUser}
    />
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
