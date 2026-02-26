import { useState } from 'react';
import Auth from './components/Auth';
import Chat from './components/Chat';
import YouTubeChannelDownload from './components/YouTubeChannelDownload';
import './App.css';

function App() {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem('chatapp_user');
      if (!raw) return null;
      // Backward compatibility: previously stored as plain username string
      if (!raw.startsWith('{')) {
        return { username: raw, firstName: '', lastName: '', email: '' };
      }
      return JSON.parse(raw);
    } catch {
      return null;
    }
  });

  const handleLogin = (userObj) => {
    const payload = {
      username: userObj.username,
      firstName: userObj.firstName || '',
      lastName: userObj.lastName || '',
      email: userObj.email || '',
    };
    localStorage.setItem('chatapp_user', JSON.stringify(payload));
    setUser(payload);
  };

  const handleLogout = () => {
    localStorage.removeItem('chatapp_user');
    setUser(null);
  };

  const [activeTab, setActiveTab] = useState('chat');

  if (!user) {
    return <Auth onLogin={handleLogin} />;
  }

  return (
    <div className="app-root">
      <header className="app-tabs-bar" role="navigation" aria-label="Main tabs">
        <button
          type="button"
          className={`app-tab ${activeTab === 'chat' ? 'active' : ''}`}
          onClick={() => setActiveTab('chat')}
          aria-current={activeTab === 'chat' ? 'page' : undefined}
        >
          Chat
        </button>
        <button
          type="button"
          className={`app-tab ${activeTab === 'yt' ? 'active' : ''}`}
          onClick={() => setActiveTab('yt')}
          aria-current={activeTab === 'yt' ? 'page' : undefined}
        >
          YouTube Channel Download
        </button>
        <div className="app-tabs-spacer" />
        <button type="button" className="sidebar-logout" onClick={handleLogout}>
          Log out
        </button>
      </header>
      <main className="app-tabs-content">
        {activeTab === 'chat' ? (
          <Chat user={user} onLogout={handleLogout} />
        ) : (
          <YouTubeChannelDownload user={user} />
        )}
      </main>
    </div>
  );
}

export default App;
