
import { useState,useEffect } from 'react'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import viteLogo from './assets/vite.svg'
import './App.css'

function App() {
  const [text, setText] = useState("");
  const [result, setResult] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [showCorrectionForm, setShowCorrectionForm] = useState(false);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [note, setNote] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [authMode, setAuthMode] = useState("login"); // "login" or "signup"
  const [authError, setAuthError] = useState("");

  async function handleClassify() {
    const response= await fetch("http://localhost:5000/classify", {
      method: "POST",
      headers: { "Content-Type" : "application/json", Authorization: `Bearer ${token}`},
      body: JSON.stringify({text:text}), 
    });
    const data = await response.json();
    console.log(data);
    setResult(data);
    setConfirmed(false);
    setShowCorrectionForm(false);
  }
  function handleConfirm(){
    setConfirmed(true);
  }
  function handleReject(){
    setShowCorrectionForm(true);
  }

  useEffect(() =>{
    async function loadCategories() {
      const response= await fetch("http://localhost:5000/categories",{
        headers: {Authorization:`Bearer ${token}`},
      });
      const data = await response.json();
      if(response.ok){
      setCategories(data.categories);
      }
    }
    loadCategories();
  }, [token]);

  async function handleSubmitCorrection(){
    setResult({...result,Category:selectedCategory});
    setConfirmed(true);
    setShowCorrectionForm(false);

    await fetch("http://localhost:5000/correct", {
      method:"POST",
      headers:{"Content-Type":"application/json", Authorization:`Bearer ${token}`},
      body:JSON.stringify({text:text, corrected_category:selectedCategory, note:note})
    })
  }

  async function handleAuth() {
    setAuthError("");
    const endpoint = authMode === "login" ? "login":"signup";

    const response = await fetch(`http://localhost:5000/${endpoint}`,{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({email:authEmail,password:authPassword}),
    });

    const data = await response.json();
    if(!response.ok){
      setAuthError(data.error);
      return;
    }
    if(authMode==="login"){
      setToken(true);
      localStorage.setItem("token",data.token);
    }else{
      setAuthMode("login");
    }
  }

  function handleLogout() {
          setToken("");
          localStorage.removeItem("token");
        }

 return (
  <div>
    {!token && (
      <div className="auth-form">
        <h2>{authMode === "login" ? "Log In" : "Sign Up"}</h2>
        <input
          type="email"
          placeholder="Email"
          value={authEmail}
          onChange={(e) => setAuthEmail(e.target.value)}
        />
        <input
          type="password"
          placeholder="Password"
          value={authPassword}
          onChange={(e) => setAuthPassword(e.target.value)}
        />
        <button onClick={handleAuth}>{authMode === "login" ? "Log In" : "Sign Up"}</button>
        {authError && <p className="error">{authError}</p>}
        <p onClick={() => setAuthMode(authMode === "login" ? "signup" : "login")} style={{cursor: "pointer", textDecoration: "underline"}}>
          {authMode === "login" ? "Need an account? Sign up" : "Already have an account? Log in"}
        </p>
      </div>
    )}

    {token && (
      <div className='page'>
        <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
        <h1 className='header'>Expense Ledger</h1>
        <button className="logout-btn" onClick={handleLogout}>Log Out</button>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} />
        <button onClick={handleClassify}>Classify</button>
        {result && (
          <div className='receipt'>
            <p className='receipt-row'>Category: {result.Category}</p>
            <p className='receipt-row'>Amount: {result.Amount}</p>
            <p className='receipt-row'>Type: <span className={result.Type === "Income" ? "income" : "expense"}>{result.Type}</span></p>
            <p className="receipt-row">Confidence: {Math.round(result.Confidence * 100)}%</p>
          </div>
        )}
        {result && !confirmed && (
          <div className='confirm-prompt'>
            <p>Is this correct?</p>
            <button onClick={handleConfirm}>Yes</button>
            <button onClick={handleReject}>No</button>
          </div>
        )}
        {showCorrectionForm && (
          <div className='correction-form'>
            <p>What's the correct category?</p>
            <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)}>
              <option value="">-- Select --</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <button onClick={handleSubmitCorrection}>Submit Correction</button>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional: describe what was wrong"
              rows={2}
            />
          </div>
        )}
      </div>
    )}
  </div>
);
}

export default App