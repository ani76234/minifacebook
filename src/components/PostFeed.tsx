import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Heart, MessageSquare, Send } from "lucide-react";
import { toast } from "sonner";

const API_BASE_URL = "http://localhost:5000/api";

interface Post {
  post_id: number;
  username: string;
  content: string;
  created_at: string;
}

export const PostFeed = () => {
  const [posts, setPosts] = useState<Post[]>([]);
  const [newPost, setNewPost] = useState("");

  // Load posts
  const loadPosts = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/posts`);
      const data = await res.json();
      setPosts(data);
    } catch {
      toast.error("Failed to load posts");
    }
  };

  useEffect(() => {
    loadPosts();
    const interval = setInterval(loadPosts, 10000);
    return () => clearInterval(interval);
  }, []);

  const handlePost = async () => {
    const userId = localStorage.getItem("userId");
    if (!userId) return toast.error("Please login again");
    if (!newPost.trim()) return toast.error("Post cannot be empty");

    try {
      const res = await fetch(`${API_BASE_URL}/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: Number(userId), content: newPost }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Post shared successfully!");
        setNewPost("");
        loadPosts();
      } else toast.error("Failed to post");
    } catch {
      toast.error("Server error");
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-4">
      <Card className="shadow-soft border-0">
        <CardHeader>
          <h3 className="font-semibold text-lg">Create a Post</h3>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="What's on your mind?"
            value={newPost}
            onChange={(e) => setNewPost(e.target.value)}
            className="resize-none min-h-[100px]"
          />
          <Button onClick={handlePost} className="w-full bg-gradient-primary hover:opacity-90">
            <Send className="h-4 w-4 mr-2" />
            Post Update
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {posts.map((post) => (
          <Card key={post.post_id} className="shadow-soft border-0">
            <CardHeader>
              <div className="flex items-center gap-3">
                <Avatar>
                  <AvatarFallback className="bg-gradient-primary text-white">
                    {post.username?.split(" ").map(n => n[0]).join("") || "U"}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-semibold">{post.username}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(post.created_at).toLocaleString()}
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <p>{post.content}</p>
              <div className="flex gap-4 pt-2 border-t mt-2">
                <Button variant="ghost" size="sm"><Heart className="h-4 w-4" /> Like</Button>
                <Button variant="ghost" size="sm"><MessageSquare className="h-4 w-4" /> Comment</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};
