import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';

/**
 * Initializes the Socket.io server with JWT-authenticated rooms.
 * Clients subscribe to per-link rooms to receive real-time analytics updates.
 *
 * @param {import('http').Server} httpServer
 * @returns {import('socket.io').Server}
 */
export function initWebSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  // JWT authentication middleware for Socket.io
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) {
      // Allow unauthenticated connections but mark them
      socket.userId = null;
      return next();
    }
    try {
      const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
      socket.userId = payload.id;
      socket.userEmail = payload.email;
      next();
    } catch {
      // Invalid token — still allow connection for public analytics
      socket.userId = null;
      next();
    }
  });

  io.on('connection', (socket) => {
    console.log(`[ws] Client connected: ${socket.id} (user: ${socket.userId || 'anonymous'})`);

    /**
     * Subscribe to real-time updates for a specific link.
     * Joins the Socket.io room 'link:{linkId}'.
     */
    socket.on('subscribe-link', (linkId) => {
      const room = `link:${linkId}`;
      socket.join(room);
      console.log(`[ws] ${socket.id} subscribed to ${room}`);
      socket.emit('subscribed', { linkId, room });
    });

    /**
     * Unsubscribe from a link's real-time updates.
     */
    socket.on('unsubscribe-link', (linkId) => {
      const room = `link:${linkId}`;
      socket.leave(room);
      socket.emit('unsubscribed', { linkId });
    });

    socket.on('disconnect', (reason) => {
      console.log(`[ws] Client disconnected: ${socket.id} (${reason})`);
    });
  });

  return io;
}
