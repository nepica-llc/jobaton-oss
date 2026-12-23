import { useState, useEffect, useRef, useCallback } from "react";
import { Mic, MicOff, Phone, PhoneOff, Sparkles, Loader2, BookOpen, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";

type Tab = "prep" | "mock";
type ChatMsg = { role: "user" | "assistant"; content: string };

const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
const hasSpeech = !!SpeechRecognition;

function pickFemaleVoice(): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices();
  return voices.find(v => /female|samantha|victoria|karen|zira|jenny/i.test(v.name)) || voices.find(v => v.lang.startsWith("en")) || voices[0] || null;
}

function speak(text: string, onEnd?: () => void) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = pickFemaleVoice();
  u.rate = 1;
  if (onEnd) u.onend = onEnd;
  speechSynthesis.speak(u);
}

export default function Interview() {
  const [tab, setTab] = useState<Tab>("prep");
  const [resumes, setResumes] = useState<any[]>([]);
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [prepData, setPrepData] = useState<any>(null);

  // Mock interview state
  const [selectedResume, setSelectedResume] = useState("");
  const [mockStarted, setMockStarted] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [interim, setInterim] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [fallbackInput, setFallbackInput] = useState("");
  const recognitionRef = useRef<any>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const finalTranscript = useRef("");

  useEffect(() => {
    api.getResumes().then((d: any) => setResumes(d || [])).catch(() => {});
    speechSynthesis.getVoices(); // prime voice list
  }, []);

  useEffect(() => {
    transcriptRef.current?.scrollTo(0, transcriptRef.current.scrollHeight);
  }, [messages, interim]);

  const handlePrepGenerate = async () => {
    if (!jobTitle.trim() || !jobDescription.trim()) { toast.error("Enter a job title and description"); return; }
    setLoading(true);
    try {
      setPrepData(await api.interviewPrep(jobTitle, company, jobDescription, "technical"));
    } catch (err: any) { toast.error(err.message); }
    finally { setLoading(false); }
  };

  // --- Voice / mock logic ---

  const sendToAI = useCallback(async (text: string, history: ChatMsg[]) => {
    const userMsg: ChatMsg = { role: "user", content: text };
    const updated = [...history, userMsg];
    setMessages(updated);
    setSending(true);
    try {
      const resume = resumes.find((r: any) => r.id === selectedResume);
      const resumeText = resume?.rawText || "";
      const res = await api.mockInterview(jobTitle, jobDescription, resumeText, updated);
      const aiMsg: ChatMsg = { role: "assistant", content: res.content };
      const full = [...updated, aiMsg];
      setMessages(full);
      setSpeaking(true);
      speak(res.content, () => setSpeaking(false));
    } catch (err: any) { toast.error(err.message); }
    finally { setSending(false); }
  }, [resumes, selectedResume, jobTitle, jobDescription]);

  const startMock = async () => {
    if (!jobTitle.trim()) { toast.error("Enter a job title first"); return; }
    setMockStarted(true);
    setSending(true);
    try {
      const resume = resumes.find((r: any) => r.id === selectedResume);
      const resumeText = resume?.rawText || resume?.summary || "";
      // Sarah persona via initial context message (not shown in UI)
      const seed: ChatMsg[] = [{ role: "user", content: "You are Sarah, a warm but professional female interviewer. Introduce yourself as Sarah briefly and begin the interview. Keep responses conversational and concise." }];
      const res = await api.mockInterview(jobTitle, jobDescription, resumeText, seed);
      const msgs: ChatMsg[] = [{ role: "assistant", content: res.content }];
      setMessages(msgs);
      setSpeaking(true);
      speak(res.content, () => setSpeaking(false));
    } catch (err: any) { toast.error(err.message); setMockStarted(false); }
    finally { setSending(false); }
  };

  const toggleRecording = useCallback(() => {
    if (recording) {
      recognitionRef.current?.stop();
      setRecording(false);
      const text = finalTranscript.current.trim();
      if (text) sendToAI(text, messages);
      finalTranscript.current = "";
      setInterim("");
      return;
    }
    if (!hasSpeech) return;
    speechSynthesis.cancel();
    setSpeaking(false);
    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    rec.onresult = (e: any) => {
      let final = "", inter = "";
      for (let i = 0; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t + " "; else inter += t;
      }
      finalTranscript.current = final;
      setInterim(final + inter);
    };
    rec.onerror = () => { setRecording(false); };
    rec.onend = () => { setRecording(false); };
    recognitionRef.current = rec;
    rec.start();
    setRecording(true);
  }, [recording, messages, sendToAI]);

  const endInterview = () => {
    recognitionRef.current?.stop();
    speechSynthesis.cancel();
    setMockStarted(false);
    setMessages([]);
    setRecording(false);
    setSpeaking(false);
    setInterim("");
    finalTranscript.current = "";
  };

  // Space bar toggle
  useEffect(() => {
    if (!mockStarted) return;
    const handler = (e: KeyboardEvent) => {
      if (e.code === "Space" && e.target === document.body) { e.preventDefault(); toggleRecording(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [mockStarted, toggleRecording]);

  const inputCls = "w-full px-3 py-2 border border-white/10 bg-white/5 rounded-lg text-sm text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="animate-fade-in max-w-4xl">
      <h1 className="text-2xl font-bold text-white mb-1">Interview</h1>
      <p className="text-sm text-white/50 mb-4">Prepare for interviews with AI-generated prep and mock sessions.</p>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-white/5 p-1 rounded-lg w-fit">
        <button onClick={() => setTab("prep")} className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition-colors ${tab === "prep" ? "bg-white/10 text-white shadow-sm" : "text-white/50 hover:text-white/70"}`}>
          <BookOpen className="h-4 w-4" /> Prep Guide
        </button>
        <button onClick={() => setTab("mock")} className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition-colors ${tab === "mock" ? "bg-white/10 text-white shadow-sm" : "text-white/50 hover:text-white/70"}`}>
          <MessageSquare className="h-4 w-4" /> Mock Interview
        </button>
      </div>

      {/* Shared inputs */}
      <div className="grid sm:grid-cols-2 gap-3 mb-6">
        <div>
          <label className="block text-xs font-medium text-white/60 mb-1">Job Title</label>
          <input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Senior Software Engineer" className={inputCls} />
        </div>
        <div>
          <label className="block text-xs font-medium text-white/60 mb-1">Company (optional)</label>
          <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Google" className={inputCls} />
        </div>
      </div>

      {/* Prep Tab */}
      {tab === "prep" && (
        <div>
          <div className="mb-4">
            <label className="block text-xs font-medium text-white/60 mb-1">Job Description</label>
            <textarea value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} rows={6} placeholder="Paste the full job description..." className={inputCls + " resize-none"} />
          </div>
          <button onClick={handlePrepGenerate} disabled={loading} className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? "Generating..." : "Generate Prep Guide"}
          </button>

          {prepData && (
            <div className="mt-6 space-y-4">
              {prepData.overview && (
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-blue-300 mb-1">Overview</h3>
                  <p className="text-sm text-blue-200">{prepData.overview}</p>
                </div>
              )}

              {prepData.rounds?.map((round: any, i: number) => (
                <div key={i} className="bg-white/5 border border-white/10 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-white">{round.name}</h3>
                    <span className="text-xs text-white/40">{round.duration}</span>
                  </div>
                  <p className="text-sm text-white/60 mb-3">{round.description}</p>
                  {round.questions?.map((q: any, qi: number) => (
                    <div key={qi} className="mb-3 pl-3 border-l-2 border-blue-500/30">
                      <p className="text-sm font-medium text-white/90">{q.question}</p>
                      {q.tip && <p className="text-xs text-white/40 mt-1">Tip: {q.tip}</p>}
                    </div>
                  ))}
                </div>
              ))}

              {prepData.behavioralQuestions?.length > 0 && (
                <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-white mb-3">Behavioral Questions</h3>
                  {prepData.behavioralQuestions.map((q: any, i: number) => (
                    <div key={i} className="mb-3 pl-3 border-l-2 border-purple-500/30">
                      <p className="text-sm font-medium text-white/90">{q.question}</p>
                      {q.framework && <p className="text-xs text-white/40 mt-1">{q.framework}</p>}
                    </div>
                  ))}
                </div>
              )}
              {/* Tips section removed per user request */}
            </div>
          )}
        </div>
      )}

      {/* Mock Tab — Voice-based */}
      {tab === "mock" && (
        <div>
          {!mockStarted ? (
            <div className="bg-white/5 rounded-xl border border-white/10 p-6">
              <div className="mb-4">
                <label className="block text-xs font-medium text-white/60 mb-1">Select Resume (optional)</label>
                <select value={selectedResume} onChange={(e) => setSelectedResume(e.target.value)} className={inputCls + " bg-white/5"}>
                  <option value="">No resume</option>
                  {resumes.map((r: any) => (
                    <option key={r.id} value={r.id}>{r.fullName || r.name}</option>
                  ))}
                </select>
              </div>
              <div className="mb-4">
                <label className="block text-xs font-medium text-white/60 mb-1">Job Description</label>
                <textarea value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} rows={4} placeholder="Paste JD for context..." className={inputCls + " resize-none"} />
              </div>
              {!hasSpeech && (
                <p className="text-xs text-amber-400 mb-3">Voice input requires Chrome. You can type your answers instead.</p>
              )}
              <button onClick={startMock} className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors">
                <Phone className="h-4 w-4" /> Start Mock Interview
              </button>
            </div>
          ) : (
            <div className="rounded-xl overflow-hidden border border-white/10" style={{ background: "#0b0d12" }}>
              {/* Top bar */}
              <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 bg-white/5">
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <div className={`w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center text-white text-sm font-bold ${speaking ? "ring-2 ring-purple-400 ring-offset-2 ring-offset-[#0b0d12]" : ""}`}>S</div>
                    {speaking && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-green-400 rounded-full animate-pulse" />}
                  </div>
                  <div>
                    <span className="text-sm font-medium text-white">Sarah</span>
                    <span className="text-xs text-white/40 ml-2">{speaking ? "Speaking..." : sending ? "Thinking..." : "Interviewer"}</span>
                  </div>
                </div>
                <button onClick={endInterview} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-medium rounded-lg transition-colors">
                  <PhoneOff className="h-3.5 w-3.5" /> End
                </button>
              </div>

              {/* Transcript */}
              <div ref={transcriptRef} className="p-4 space-y-3 overflow-y-auto" style={{ height: 360 }}>
                {messages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                    {msg.role === "assistant" && (
                      <div className="w-6 h-6 rounded-full bg-purple-600 flex items-center justify-center text-white text-xs font-bold mr-2 mt-0.5 shrink-0">S</div>
                    )}
                    <div className={`max-w-[75%] rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${msg.role === "user" ? "bg-blue-600 text-white" : "bg-white/10 text-white/90"}`}>
                      {msg.content}
                    </div>
                  </div>
                ))}
                {sending && (
                  <div className="flex justify-start">
                    <div className="w-6 h-6 rounded-full bg-purple-600 flex items-center justify-center text-white text-xs font-bold mr-2 mt-0.5 shrink-0">S</div>
                    <div className="bg-white/10 rounded-xl px-3.5 py-2.5">
                      <Loader2 className="h-4 w-4 animate-spin text-white/40" />
                    </div>
                  </div>
                )}
                {interim && recording && (
                  <div className="flex justify-end">
                    <div className="max-w-[75%] rounded-xl px-3.5 py-2.5 text-sm bg-blue-600/40 text-white/60 italic">{interim}</div>
                  </div>
                )}
              </div>

              {/* Controls */}
              <div className="border-t border-white/10 p-4 flex items-center justify-center gap-4">
                {hasSpeech ? (
                  <button
                    onClick={toggleRecording}
                    disabled={sending}
                    className={`flex items-center gap-2 px-6 py-3 rounded-full font-medium text-sm transition-all disabled:opacity-40 ${
                      recording
                        ? "bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/30"
                        : "bg-white/10 hover:bg-white/20 text-white"
                    }`}
                  >
                    {recording ? (
                      <>
                        <span className="relative flex h-3 w-3"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" /><span className="relative inline-flex rounded-full h-3 w-3 bg-white" /></span>
                        Listening... tap to send
                      </>
                    ) : (
                      <><Mic className="h-4 w-4" /> Tap to Speak</>
                    )}
                  </button>
                ) : (
                  <form onSubmit={(e) => { e.preventDefault(); if (fallbackInput.trim() && !sending) { sendToAI(fallbackInput.trim(), messages); setFallbackInput(""); } }} className="flex gap-2 w-full max-w-lg">
                    <input value={fallbackInput} onChange={(e) => setFallbackInput(e.target.value)} placeholder="Type your answer..." className="flex-1 px-3 py-2 border border-white/10 bg-white/5 rounded-lg text-sm text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    <button type="submit" disabled={!fallbackInput.trim() || sending} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors text-sm">Send</button>
                  </form>
                )}
                {hasSpeech && (
                  <span className="text-xs text-white/30">or press Space</span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
