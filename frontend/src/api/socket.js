import { io } from "socket.io-client";

// One shared Socket.IO connection for the whole app.
// It connects after login and disconnects on logout (see AuthContext.jsx).
const socket = io("http://localhost:5000", {
  autoConnect: false,

  // Send the latest JWT every time the socket connects
  auth: (callback) => {
    callback({ token: localStorage.getItem("token") });
  },
});

export default socket;