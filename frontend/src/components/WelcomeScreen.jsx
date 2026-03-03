const SUGGESTIONS = [
  'Explain quantum computing',
  'Write a Python sort function',
  'What is the capital of France?',
  'Tell me a fun fact about space',
];

export default function WelcomeScreen({ onSendMessage }) {
  return (
    <div className="welcome-screen">
      <div className="welcome-icon">CA</div>
      <div className="welcome-title">Claude Assistant</div>
      <div className="welcome-subtitle">How can I help you today?</div>
      <div className="suggestions">
        {SUGGESTIONS.map((s) => (
          <button key={s} className="suggestion-btn" onClick={() => onSendMessage(s)}>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
