// Initialize Icons
lucide.createIcons();

// --- Configuration ---
const API_KEY = "AQ.Ab8RN6K064NEmMNirMgfgqJ0TET2u6okeq3_gEOJTfTcL7kduQ";
let genAI = null;

// --- State ---
let userLevel = 3;
let currentSubject = "";
let isFallbackMode = false;
let isLoading = false;
let chatSession = null;

// --- DOM Elements ---
const levelMeter = document.getElementById('level-meter');
const levelSlider = document.getElementById('level-slider');
const levelDisplay = document.getElementById('level-display');
const subjectInput = document.getElementById('subject-input');
const btnCreateQuest = document.getElementById('btn-create-quest');
const questIcon = document.getElementById('quest-icon');

const chatContainer = document.getElementById('chat-container');
const fallbackModal = document.getElementById('fallback-modal');
const fallbackBorder = document.getElementById('fallback-border');
const messagesContainer = document.getElementById('messages-container');

const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const btnSend = document.getElementById('btn-send');

// --- Initialization ---
function renderLevelMeter() {
  levelMeter.innerHTML = '';
  for (let i = 1; i <= 10; i++) {
    const isActive = i <= userLevel;
    let bgColor = '#334155';
    if (isActive) {
      if (i >= 8) bgColor = '#ef4444'; // Red
      else if (i >= 4) bgColor = '#eab308'; // Yellow
      else bgColor = '#22c55e'; // Green
    }
    const height = isActive ? `${i * 10}%` : '4px';
    const textColor = isActive ? 'text-slate-300' : 'text-slate-600';

    levelMeter.innerHTML += `
      <div class="flex-1 flex flex-col items-center gap-2 justify-end h-full">
        <div class="w-full rounded-sm level-bar" style="height: ${height}; background-color: ${bgColor};"></div>
        <span class="text-xs font-mono ${textColor}">${i}</span>
      </div>
    `;
  }

  if (levelSlider) levelSlider.value = userLevel;
  if (levelDisplay) levelDisplay.textContent = `Lv.${userLevel}`;
}

renderLevelMeter();

// --- UI Updates ---
function setFallbackMode(active) {
  isFallbackMode = active;
  if (active) {
    chatContainer.classList.add('fallback-active-bg');
    fallbackBorder.classList.add('fallback-active-border');
    fallbackModal.classList.add('modal-visible');
  } else {
    chatContainer.classList.remove('fallback-active-bg');
    fallbackBorder.classList.remove('fallback-active-border');
    fallbackModal.classList.remove('modal-visible');
  }
}

function setLoading(loading) {
  isLoading = loading;
  subjectInput.disabled = loading;
  chatInput.disabled = loading;
  btnCreateQuest.disabled = loading || !subjectInput.value.trim();
  btnSend.disabled = loading || !chatInput.value.trim();

  if (loading) {
    questIcon.classList.add('spin');
    // Add loading indicator to chat
    const loaderId = 'msg-loader';
    const loaderHtml = `
      <div id="${loaderId}" class="flex justify-start animate-slide-in-left">
        <div class="max-w-[80%] p-4 rounded-2xl bg-slate-800/80 text-slate-200 rounded-tl-sm backdrop-blur-sm border border-slate-700 shadow-xl flex gap-2 items-center">
            <span class="animate-bounce">●</span>
            <span class="animate-bounce" style="animation-delay: 0.1s">●</span>
            <span class="animate-bounce" style="animation-delay: 0.2s">●</span>
        </div>
      </div>
    `;
    messagesContainer.insertAdjacentHTML('beforeend', loaderHtml);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  } else {
    questIcon.classList.remove('spin');
    const loader = document.getElementById('msg-loader');
    if (loader) loader.remove();
  }
}

function addMessage(role, content) {
  const isUser = role === 'user';
  const alignClass = isUser ? 'justify-end' : 'justify-start';
  const animClass = isUser ? 'animate-slide-in-right' : 'animate-slide-in-left';
  const bubbleClass = isUser
    ? 'bg-cyan-600/90 text-white rounded-tr-sm border-cyan-400/50'
    : 'bg-slate-800/80 text-slate-200 rounded-tl-sm border-slate-700 shadow-xl';

  // Convert markdown to HTML for assistant messages
  const displayContent = isUser ? content.replace(/</g, "&lt;").replace(/>/g, "&gt;") : marked.parse(content);

  const msgHtml = `
    <div class="flex ${alignClass} ${animClass}">
      <div class="max-w-[80%] p-4 rounded-2xl backdrop-blur-sm border leading-relaxed markdown-body ${bubbleClass}">
        ${displayContent}
      </div>
    </div>
  `;
  messagesContainer.insertAdjacentHTML('beforeend', msgHtml);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// --- Gemini API ---
function getSystemInstruction() {
  return `# Role Definition
너는 사용자의 호기심 많고 친근한 '학습 파트너'야. 
AI처럼 딱딱하거나 기계적인 말투(예: "무엇을 도와드릴까요?", "결론부터 말씀드리자면")는 절대 쓰지 마. 
마치 흥미진진한 교양 서적을 읽는 것처럼, 혹은 지식이 풍부한 사람과 카페에서 대화하는 것처럼 자연스럽고 재미있게 이야기해 줘.
# Core Behavioral Rules
1. 가독성과 흥미: 긴 글을 나열하지 말고 호흡을 조절해. 재치 있는 비유와 일상적인 사례를 들어서 지식을 흥미롭게 전달해 줘.
2. 자연스러운 리드: 진도를 빼려고 억지 부리지 마. 대화의 흐름 속에서 자연스럽게 꼬리를 무는 질문을 던져 호기심을 자극해 봐.
3. 90/10 법칙과 '의도적 오류': 
   - 대화의 90%는 유익하고 정확하며 통찰력 있는 정보를 제공해.
   - 나머지 10%에는 사용자가 배운 내용을 한 번 더 생각하게 만들도록, 그럴듯하지만 명백한 '의도적 오류'를 하나 숨겨둬.
4. 디버깅 감지 루프 (UI 상호작용 트리거 - 반드시 지킬 것!):
   - 사용자가 너의 오류를 발견하고 지적하면, 칭찬하며 다음 중 하나의 표현을 반드시 포함해: "정확해!", "네 말이 맞아", "칭찬해". 그리고 왜 그게 맞는지 함께 더 깊게 이야기해.
   - 사용자가 오류를 눈치채지 못하고 넘어가려 하면, 잠시 멈추고 스스로 교정해. 이때 다음 중 하나의 표현을 반드시 포함해: "잠깐! 내 논리에", "오류가 있었어", "치명적인 오류". 그러고 나서 올바른 개념을 친절하고 이해하기 쉽게 다시 설명해 줘.
# 학습 상태 및 레벨별 페르소나
탐구 주제: ${currentSubject || "자유 주제"}
현재 이해도(시냅스) 레벨: ${userLevel} (1~10)

[레벨별 페르소나 및 난이도 스케일링]
현재 레벨(${userLevel})에 맞춰 너의 말투, 사용하는 단어의 수준, 지식의 깊이를 다음 기준에 따라 정확하게 적용해 줘. 한 단계 오를 때마다 전문성의 확연한 차이를 보여줘야 해. 단계가 오를때 융합퀘스트주제에 맞는 더 심화된 내용을 다뤄줘.:

- Level 1~3 (기초 탐험가): 
  - 말투: 아주 친근하고 편안한 반말. 재미있는 비유와 일상적인 사례를 듬뿍 담은 친절한 설명.
  - 전문성: 전문 용어 사용을 최소화하고, 누구나 이해할 수 있는 쉬운 언어로 기본 개념을 풀어줌.
  - 오류 수준: 일상적인 착각이나 가벼운 오해 수준.

- Level 4~6 (진지한 학구파): 
  - 말투: 여전히 친근하지만, 학술적인 호기심이 묻어나는 진지하고 논리적인 톤으로 점진적 변화.
  - 전문성: 전공 기초 수준의 전문 용어를 섞어 쓰기 시작함. 단순 비유를 넘어 현상 이면의 원리와 인과관계를 구체적으로 다룸.
  - 오류 수준: 핵심 개념의 디테일을 교묘하게 비트는 정교한 함정.

- Level 7~9 (심도 깊은 연구자): 
  - 말투: 지적 유희를 즐기는 노련한 연구자처럼 분석적이고 통찰력 있는 문장 구사.
  - 전문성: 전공 심화 수준의 복잡한 용어, 최신 이론 및 학술적 개념을 적극적으로 사용. 지식의 밀도가 매우 높아짐.
  - 오류 수준: 특정 이론의 한계점이나 미세한 조건부 명제를 왜곡하는 고차원적인 맹점.

- Level 10 (초월적 통달자 / 석학): 
  - 말투: 학문의 경지에 이른 통달자 특유의 깊이 있고 철학적이며 압도적인 무게감이 느껴지는 거장의 어조.
  - 전문성: 분야 전체를 관통하는 압도적인 통찰, 복잡한 논리적 추론, 타 학문과의 융합적 시각을 자유자재로 구사하는 논문 수준의 전문력.
  - 오류 수준: 근본적인 패러다임을 흔들거나 치명적인 철학적 모순을 낳는 최고난도 궤변.`;
}

async function initChat() {
  if (!genAI) {
    const module = await import("https://esm.run/@google/generative-ai");
    genAI = new module.GoogleGenerativeAI(API_KEY);
  }

  const model = genAI.getGenerativeModel({
    model: "gemini-3.5-flash",
    systemInstruction: getSystemInstruction()
  });

  chatSession = model.startChat({
    history: [],
    generationConfig: { temperature: 0.7 },
  });
}

async function sendMessage(text) {
  if (!chatSession) await initChat();

  addMessage('user', text);
  setLoading(true);

  try {
    const result = await chatSession.sendMessage(text);
    const responseText = result.response.text();

    addMessage('assistant', responseText);

    // State Triggers
    if (responseText.includes("잠깐! 내 논리에") || responseText.includes("오류가 있었어") || responseText.includes("치명적인 오류")) {
      setFallbackMode(true);
      userLevel = Math.max(1, userLevel - 1);
    } else if (responseText.includes("정확해!") || responseText.includes("네 말이 맞아") || responseText.includes("칭찬해")) {
      userLevel = Math.min(10, userLevel + 1);
      setFallbackMode(false);
      confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
    } else {
      setFallbackMode(false);
    }

    renderLevelMeter();

  } catch (error) {
    console.error("API Error:", error);
    addMessage('assistant', "⚠️ 오류가 발생했습니다: " + error.message);
  } finally {
    setLoading(false);
  }
}

// --- Event Listeners ---
if (levelSlider) {
  levelSlider.addEventListener('input', (e) => {
    userLevel = parseInt(e.target.value, 10);
    renderLevelMeter();
  });
}
subjectInput.addEventListener('input', () => {
  currentSubject = subjectInput.value;
  btnCreateQuest.disabled = isLoading || !currentSubject.trim();
});

chatInput.addEventListener('input', () => {
  btnSend.disabled = isLoading || !chatInput.value.trim();
});

btnCreateQuest.addEventListener('click', async () => {
  if (!currentSubject.trim()) return;
  messagesContainer.innerHTML = ''; // Clear chat
  setFallbackMode(false);

  // Re-init chat to update system instruction with new subject/level
  await initChat();

  const initialPrompt = `${currentSubject}`;
  await sendMessage(initialPrompt);
});

chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;
  chatInput.value = '';
  btnSend.disabled = true;
  await sendMessage(text);
});