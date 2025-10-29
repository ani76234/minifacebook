import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send } from "lucide-react";
import { toast } from "sonner";

const API_BASE_URL = "http://localhost:5000/api";

interface Message {
  message_id: number;
  sender_id: number;
  receiver_id: number;
  message_text: string;
  sent_at: string;
}

export const ChatPanel = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [activeChatId] = useState(2); // placeholder receiver id
  const scrollRef = useRef<HTMLDivElement>(null);
  const userId = Number(localStorage.getItem("userId"));

  const fetchMessages = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/chat/${userId}/${activeChatId}`);
      const data = await res.json();
      if (Array.isArray(data)) setMessages(data);
    } catch {
      toast.error("Failed to fetch messages");
    }
  };

  useEffect(() => {
    fetchMessages();
    const i = setInterval(fetchMessages, 4000);
    return () => clearInterval(i);
  }, [activeChatId]);

  useEffect(() => {
    if (scrollRef.current)
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const handleSend = async () => {
    if (!newMessage.trim()) return;
    try {
      await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderId: userId,
          receiverId: activeChatId,
          text: newMessage,
        }),
      });
      setNewMessage("");
      fetchMessages();
    } catch {
      toast.error("Failed to send message");
    }
  };

  return (
    <Card className="max-w-3xl mx-auto h-[80vh] flex flex-col border-0 shadow-soft">
      <CardHeader>
        <CardTitle>Messages</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col flex-1">
        <ScrollArea ref={scrollRef} className="flex-1 p-2">
          {messages.map((msg) => (
            <div
              key={msg.message_id}
              className={`my-2 flex ${
                msg.sender_id === userId ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`rounded-xl px-3 py-2 ${
                  msg.sender_id === userId
                    ? "bg-gradient-primary text-white"
                    : "bg-muted"
                }`}
              >
                {msg.message_text}
              </div>
            </div>
          ))}
        </ScrollArea>
        <div className="flex gap-2 mt-2">
          <Input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type a message..."
          />
          <Button onClick={handleSend} className="bg-gradient-primary">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
