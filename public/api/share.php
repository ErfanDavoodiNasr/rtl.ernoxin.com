<?php
// Zero-database immutable share endpoint for cPanel.
// Stores each shared document as: ../shares/<uuid-v4>/content.json
// No edit, no delete, no expiration.

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$maxBytes = 2 * 1024 * 1024; // 2 MB
$raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
if ($raw === false || strlen($raw) === 0) {
    http_response_code(400);
    echo json_encode(['error' => 'Empty request body']);
    exit;
}
if (strlen($raw) > $maxBytes) {
    http_response_code(413);
    echo json_encode(['error' => 'Content exceeds maximum allowed size']);
    exit;
}

$data = json_decode($raw, true);
if (!is_array($data) || !isset($data['content']) || !is_string($data['content'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid JSON payload']);
    exit;
}

$content = $data['content'];
if (trim($content) === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Content cannot be empty']);
    exit;
}

// Generate cryptographically secure UUID v4
$bytes = random_bytes(16);
$bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
$bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
$uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));

$baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'shares';
$shareDir = $baseDir . DIRECTORY_SEPARATOR . $uuid;
$targetFile = $shareDir . DIRECTORY_SEPARATOR . 'content.json';

if (!is_dir($shareDir) && !mkdir($shareDir, 0755, true)) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to create share directory']);
    exit;
}

// Never overwrite an existing share
if (file_exists($targetFile)) {
    http_response_code(409);
    echo json_encode(['error' => 'Share ID collision']);
    exit;
}

$payload = json_encode([
    'id' => $uuid,
    'content' => $content,
    'createdAt' => gmdate('c'),
], JSON_UNESCAPED_UNICODE);

if ($payload === false || file_put_contents($targetFile, $payload, LOCK_EX) === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to save share']);
    exit;
}

http_response_code(201);
echo json_encode([
    'id' => $uuid,
    'url' => '/?s=' . $uuid,
]);
