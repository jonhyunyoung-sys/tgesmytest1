import http from 'node:http';
import { spawn } from 'node:child_process';

const HOST = '127.0.0.1';
const PORT = Number(process.env.AGY_BRIDGE_PORT || 8045);

const DEFAULT_MODEL_ALIASES = new Set([
  '',
  'agy',
  'default',
  'auto',
  'gemini-2.5-pro',
  'gemini-2.5-flash',
]);

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function runAgyPrompt(promptText, requestedModel) {
  return new Promise((resolve, reject) => {
    const args = [
      '--disable-slash-commands',
      '--output-format',
      'text',
      '--effort',
      'low',
    ];

    const cleanModel = String(requestedModel || '').trim();
    if (cleanModel && !DEFAULT_MODEL_ALIASES.has(cleanModel.toLowerCase())) {
      args.push('--model', cleanModel);
    }

    // Pass prompt via -p=<prompt> so flags are never confused with prompt text
    args.push(`-p=${promptText}`);

    const child = spawn('agy', args, {
      shell: false,
      windowsHide: true,
      env: process.env,
    });

    let stdout = '';
    let stderr = '';

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });

    child.on('error', (err) => {
      reject(new Error(`agy CLI 실행 실패 (${err.message}). agy가 PATH에 설치되어 있는지 확인하세요.`));
    });

    child.on('close', (code) => {
      if (code === 0 && stdout.trim()) {
        resolve(stdout.trim());
      } else {
        reject(
          new Error(
            `agy CLI 오류 (exit ${code}): ${stderr.trim() || stdout.trim() || '응답 없음'}`
          )
        );
      }
    });
  });
}

function formatMessagesToPrompt(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return '';
  const systemParts = [];
  const userParts = [];

  for (const m of messages) {
    const role = m?.role || 'user';
    const text =
      typeof m?.content === 'string'
        ? m.content
        : Array.isArray(m?.content)
          ? m.content.map((p) => p?.text || '').join('\n')
          : '';
    if (!text.trim()) continue;
    if (role === 'system') {
      systemParts.push(text.trim());
    } else {
      userParts.push(text.trim());
    }
  }

  const sections = [];
  if (systemParts.length > 0) {
    sections.push(`[지침]\n${systemParts.join('\n\n')}`);
  }
  if (userParts.length > 0) {
    sections.push(`[요청]\n${userParts.join('\n\n')}`);
  }
  sections.push(
    '[출력 규칙] 파일 수정이나 도구 실행 없이 요청된 최종 한국어 텍스트 본문만 간결하게 출력하세요.'
  );
  return sections.join('\n\n');
}

const server = http.createServer((req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && (urlPath === '/' || urlPath === '/health' || urlPath === '/v1/models')) {
    sendJson(res, 200, {
      ok: true,
      service: 'AGY Local Bridge (science-5-2-exam)',
      endpoint: `http://localhost:${PORT}/v1/chat/completions`,
      data: [
        { id: 'agy', object: 'model' },
        { id: 'gemini-4-neon-medium', object: 'model' },
        { id: 'gemini-4-neon-high', object: 'model' },
        { id: 'claude-sonnet-5-5-medium', object: 'model' },
      ],
    });
    return;
  }

  if (req.method === 'POST' && (urlPath === '/v1/chat/completions' || urlPath === '/chat/completions')) {
    let rawBody = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      rawBody += chunk;
    });
    req.on('end', async () => {
      try {
        const body = JSON.parse(rawBody || '{}');
        const promptText = formatMessagesToPrompt(body.messages);
        if (!promptText) {
          sendJson(res, 400, { error: { message: 'messages가 비어 있습니다.' } });
          return;
        }

        const started = Date.now();
        console.log(
          `[AGY Bridge] 요청 수신 (${new Date().toLocaleTimeString('ko-KR')}) · model=${body.model || 'agy'} · ${promptText.length}자`
        );

        const content = await runAgyPrompt(promptText, body.model);
        const elapsed = ((Date.now() - started) / 1000).toFixed(1);
        console.log(`[AGY Bridge] 완료 (${elapsed}s · ${content.length}자)`);

        sendJson(res, 200, {
          id: `agy-${Date.now()}`,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: body.model || 'agy',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content,
              },
              finish_reason: 'stop',
            },
          ],
        });
      } catch (err) {
        console.error('[AGY Bridge] 오류:', err.message);
        sendJson(res, 500, {
          error: {
            message: err.message || String(err),
          },
        });
      }
    });
    return;
  }

  sendJson(res, 404, { error: { message: `지원하지 않는 경로입니다: ${urlPath}` } });
});

server.listen(PORT, HOST, () => {
  console.log('============================================================');
  console.log('  AGY (Antigravity CLI) 로컬 연동 브리지 서버가 실행 중입니다');
  console.log(`  주소: http://localhost:${PORT}/v1`);
  console.log('  웹앱 [연동 설정] -> [Antigravity · 커스텀] 탭에서 바로 사용하세요!');
  console.log('  (종료하려면 Ctrl + C)');
  console.log('============================================================');
});
