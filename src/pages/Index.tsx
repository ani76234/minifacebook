import { useState } from "react";
import { AuthForm } from "@/components/AuthForm";
import { Navigation } from "@/components/Navigation";
import { PostFeed } from "@/components/PostFeed";
import { FriendsPanel } from "@/components/FriendsPanel";
import { ChatPanel } from "@/components/ChatPanel";
import { ProfilePanel } from "@/components/ProfilePanel";

const Index = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState("feed");
  const [userEmail, setUserEmail] = useState("");

  const handleLogin = (email: string) => {
    setUserEmail(email);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setUserEmail("");
    setActiveTab("feed");
  };

  if (!isAuthenticated) {
    return <AuthForm onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-background">
      <Navigation 
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onLogout={handleLogout}
      />
      <main className="py-6">
        {activeTab === "feed" && <PostFeed />}
        {activeTab === "friends" && <FriendsPanel />}
        {activeTab === "chat" && <ChatPanel />}
        {activeTab === "profile" && <ProfilePanel />}
      </main>
    </div>
  );
};

export default Index;
