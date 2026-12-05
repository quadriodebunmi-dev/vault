import { useState } from "react";
import { session } from "./api.js";
import Auth from "./Auth.jsx";
import Files from "./Files.jsx";

export default function App() {
  const [user, setUser] = useState(session.get());
  const signOut = () => { session.clear(); setUser(null); };
  return user ? <Files email={user.email} onSignOut={signOut} /> : <Auth onAuth={(s) => { session.set(s); setUser(s); }} />;
}
