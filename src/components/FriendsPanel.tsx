import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Check, X, Search, UserMinus } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";

const API_BASE_URL = "http://localhost:5000/api";

interface Friend {
  id: number;
  username: string;
  email: string;
}

interface FriendRequest {
  request_id: number;
  sender_name: string;
  sender_email: string;
}

export const FriendsPanel = () => {
  const userId = Number(localStorage.getItem("userId"));
  const [friends, setFriends] = useState<Friend[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [email, setEmail] = useState("");

  const loadFriends = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/friends/${userId}`);
      setFriends(await res.json());
    } catch {
      toast.error("Failed to load friends");
    }
  };

  const loadRequests = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/friends/requests/${userId}`);
      const data = await res.json();
      setRequests(data);
    } catch {
      toast.error("Failed to load requests");
    }
  };

  useEffect(() => {
    if (userId) {
      loadFriends();
      loadRequests();
    }
  }, [userId]);

  const handleAddByEmail = async () => {
    if (!email.trim()) return toast.error("Enter an email");
    try {
      const res = await fetch(`${API_BASE_URL}/friends/add-by-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senderId: userId, email }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Friend request sent!");
        setEmail("");
        loadRequests();
      } else toast.error(data.message || "Could not send request");
    } catch {
      toast.error("Server error");
    }
  };

  const handleRespond = async (requestId: number, accept: boolean) => {
    try {
      const res = await fetch(`${API_BASE_URL}/friends/respond/${requestId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accept }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(accept ? "Friend request accepted!" : "Request rejected");
        loadFriends();
        loadRequests();
      } else toast.error(data.message || "Action failed");
    } catch {
      toast.error("Server error");
    }
  };

  const handleRemoveFriend = async (friendId: number) => {
    try {
      const res = await fetch(`${API_BASE_URL}/friends/${userId}/${friendId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Friend removed");
        loadFriends();
      } else toast.error(data.message || "Failed to remove friend");
    } catch {
      toast.error("Server error");
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4">
      <Card>
        <CardHeader>
          <CardTitle>Friends</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="friends">
            <TabsList className="grid grid-cols-3 mb-4">
              <TabsTrigger value="friends">Friends ({friends.length})</TabsTrigger>
              <TabsTrigger value="requests">Requests ({requests.length})</TabsTrigger>
              <TabsTrigger value="add">Add Friend</TabsTrigger>
            </TabsList>

            <TabsContent value="friends">
              {friends.length ? (
                friends.map((f) => (
                  <Card key={f.id} className="shadow-soft border-0 mb-2">
                    <CardContent className="flex justify-between items-center p-3">
                      <div className="flex gap-3 items-center">
                        <Avatar>
                          <AvatarFallback>{f.username[0].toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-semibold">{f.username}</p>
                          <p className="text-xs text-muted-foreground">{f.email}</p>
                        </div>
                      </div>
                      <Button variant="outline" onClick={() => handleRemoveFriend(f.id)}>
                        <UserMinus className="h-4 w-4 mr-1" /> Remove
                      </Button>
                    </CardContent>
                  </Card>
                ))
              ) : (
                <p>No friends yet</p>
              )}
            </TabsContent>

            <TabsContent value="requests">
              {requests.length ? (
                requests.map((r) => (
                  <Card key={r.request_id} className="shadow-soft border-0 mb-2">
                    <CardContent className="flex justify-between items-center p-3">
                      <div>
                        <p className="font-semibold">{r.sender_name}</p>
                        <p className="text-xs text-muted-foreground">{r.sender_email}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button onClick={() => handleRespond(r.request_id, true)}>
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" onClick={() => handleRespond(r.request_id, false)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))
              ) : (
                <p>No pending requests</p>
              )}
            </TabsContent>

            <TabsContent value="add">
              <div className="flex gap-2">
                <Input
                  type="email"
                  placeholder="Enter friend's email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Button onClick={handleAddByEmail}>
                  <Search className="h-4 w-4 mr-1" /> Add
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};
