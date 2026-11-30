import { useEffect, useState } from "react";
import { AuthContext } from "./auth-context";
import socket from "../api/socket";

// Clear saved login data
const clearSession = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
};

// Read saved login — a user without a token is treated as logged out
const getSavedUser = () => {
  const savedUser = localStorage.getItem("user");
  const savedToken = localStorage.getItem("token");

  if (!savedUser || !savedToken) {
    clearSession();
    return null;
  }

  try {
    return JSON.parse(savedUser);
  } catch {
    clearSession();
    return null;
  }
};

function AuthProvider({ children }) {

  const [user, setUser] = useState(getSavedUser);

  // Socket.IO: connect when logged in, disconnect on logout / user change
  useEffect(() => {
    if (!user) return;

    socket.connect();

    return () => {
      socket.disconnect();
    };
  }, [user]);

  // Login Function — save BOTH token and user
  const login = (userData, token) => {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(userData));
    setUser(userData);
  };

  // Logout Function — remove BOTH token and user
  const logout = () => {
    clearSession();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export default AuthProvider;