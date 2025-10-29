// src/components/MessagesPanel.tsx
import React, { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Send } from "lucide-react";

const API_BASE_URL = "http://localhost:5000/api";
const SOCKET_URL = "http://localhost:5000";

interface Friend {
  id: number;
  username: string;
  email: string;
}

interface Message {
  message_id?: number;
  sender_id: number;
  receiver_id: number;
  message_text: string;
  sent_at: string;
}

export const MessagesPanel: React.FC = () => {
  // try several keys because other parts of your app used different keys
  const storedEmail =
    localStorage.getItem("userEmail") ||
    localStorage.getItem("email") ||
    localStorage.getItem("user_email") ||
    localStorage.getItem("username"); // fallback (not ideal)
  const [userEmail] = useState<string | null>(storedEmail);
  const [userId, setUserId] = useState<number | null>(null);

  const [friends, setFriends] = useState<Friend[]>([]);
  const [selectedFriend, setSelectedFriend] = useState<Friend | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // helper: scroll to bottom when messages change
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  // load friends + userId by email
  const loadFriendsAndUser = async () => {
    setErrorMsg(null);
    setLoading(true);
    if (!userEmail) {
      setErrorMsg("No user email found in localStorage. You must be logged in.");
      setLoading(false);
      return;
    }
    try {
      console.log("loading friends-with-info for", userEmail);
      const res = await fetch(`${API_BASE_URL}/friends-with-info/${encodeURIComponent(userEmail)}`);
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status} ${txt}`);
      }
      const data = await res.json();
      console.log("friends-with-info response:", data);
      if (!data.success) {
        setErrorMsg(data.message || "Failed to load user/friends");
      } else {
        setUserId(data.userId);
        setFriends(data.friends || []);
      }
    } catch (err: any) {
      console.error("loadFriendsAndUser error:", err);
      setErrorMsg(err.message || "Network error");
    } finally {
      setLoading(false);
    }
  };

  // load historic messages between current user and friend
  const loadChat = async (friendId: number) => {
    if (!userId) {
      console.warn("Cannot load chat: userId not set yet");
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/chat/${userId}/${friendId}`);
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status} ${txt}`);
      }
      const data = await res.json();
      console.log("loaded chat:", data);
      setMessages(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("loadChat error:", err);
      setMessages([]);
    }
  };

  // send message via socket (and server persists it)
  const handleSend = () => {
    if (!socketRef.current) {
      console.warn("Socket not initialized");
      return;
    }
    if (!selectedFriend || !userId) return;
    const payload = {
      senderId: userId,
      receiverId: selectedFriend.id,
      text: newMessage.trim(),
    };
    if (!payload.text) return;
    socketRef.current.emit("sendMessage", payload);
    // optimistic UI: push message immediately (server will also emit back)
    const optimistic: Message = {
      sender_id: userId,
      receiver_id: selectedFriend.id,
      message_text: payload.text,
      sent_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, optimistic]);
    setNewMessage("");
  };

  // initial load
  useEffect(() => {
    loadFriendsAndUser();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // create socket when we have userId; cleanup on unmount
  useEffect(() => {
    if (!userId) return;

    console.log("Initializing socket, joining room user_" + userId);
    const socket = io(SOCKET_URL, { transports: ["websocket", "polling"] });
    socketRef.current = socket;

    socket.on("connect", () => {
      console.log("Socket connected:", socket.id);
      socket.emit("join", userId);
    });

    socket.on("receiveMessage", (msg: Message) => {
      console.log("Socket receiveMessage:", msg);
      // If message pertains to the currently open chat, append it
      if (
        selectedFriend &&
        ((msg.sender_id === userId && msg.receiver_id === selectedFriend.id) ||
          (msg.sender_id === selectedFriend.id && msg.receiver_id === userId))
      ) {
        setMessages((prev) => [...prev, msg]);
      } else {
        // optionally, you can update friend list or show badge for unread
        console.debug("Message for another chat received", msg);
      }
    });

    socket.on("connect_error", (err) => {
      console.error("Socket connect_error:", err);
    });

    socket.on("disconnect", (reason) => {
      console.log("Socket disconnected:", reason);
    });

    return () => {
      console.log("Cleaning up socket");
      socket.disconnect();
      socketRef.current = null;
    };
  }, [userId, selectedFriend]);

  return (
    <div className="flex justify-center p-4">
      <div className="w-full max-w-6xl grid grid-cols-4 gap-4">
        {/* Left: friends */}
        <Card className="col-span-1 shadow-soft border-0">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Friends</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading ? (
              <p className="text-sm text-gray-500">Loading friends…</p>
            ) : errorMsg ? (
              <p className="text-sm text-red-500">{errorMsg}</p>
            ) : friends.length === 0 ? (
              <p className="text-sm text-gray-500">No friends yet</p>
            ) : (
              friends.map((f) => (
                <div
                  key={f.id}
                  onClick={() => {
                    setSelectedFriend(f);
                    loadChat(f.id);
                  }}
                  className={`flex items-center gap-3 p-2 rounded cursor-pointer transition-all ${
                    selectedFriend?.id === f.id ? "bg-blue-600 text-white" : "hover:bg-gray-100"
                  }`}
                >
                  <Avatar>
                    <AvatarFallback className="bg-gradient-primary text-white">
                      {(f.username || "?").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="truncate">
                    <div className="font-medium">{f.username}</div>
                    <div className="text-xs text-gray-500 truncate">{f.email}</div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Right: Chat */}
        <Card className="col-span-3 shadow-soft border-0 flex flex-col h-[75vh]">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">
              {selectedFriend ? `Chat with ${selectedFriend.username}` : "Select a friend to start chatting"}
            </CardTitle>
          </CardHeader>

          <CardContent className="flex flex-col flex-1">
            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto p-3 bg-white rounded border space-y-2"
            >
              {selectedFriend ? (
                messages.length ? (
                  messages.map((m, i) => (
                    <div
                      key={i + (m.message_id || 0)}
                      className={`p-2 rounded-lg max-w-[70%] ${m.sender_id === userId ? "ml-auto bg-blue-500 text-white" : "bg-gray-200"}`}
                    >
                      {m.message_text}
                      <div className="text-xs text-gray-400 mt-1">{new Date(m.sent_at).toLocaleString()}</div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-gray-500 text-center mt-10">No messages yet. Say hi 👋</p>
                )
              ) : (
                <p className="text-sm text-gray-500 text-center mt-10">Select a friend to start chatting</p>
              )}
            </div>

            {selectedFriend && (
              <div className="flex gap-2 mt-3">
                <Input
                  placeholder="Type a message..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSend()}
                />
                <Button onClick={handleSend} className="bg-gradient-primary">
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default MessagesPanel;
