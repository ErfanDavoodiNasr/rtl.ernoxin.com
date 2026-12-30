<?php
// Private bug-report intake for cPanel. Data is saved under /reports and
// protected by that directory's .htaccess; reports are not exposed as shares.

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$maxBytes = 2 * 1024 * 1024;
$raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
if ($raw === false || strlen($raw) === 0) {
    http_response_code(400);
    echo json_encode(['error' => 'Empty request body']);
    exit;
}
if (strlen($raw) > $maxBytes) {
    http_response_code(413);
    echo json_encode(['error' => 'Report exceeds maximum allowed size']);
    exit;
}

$data = json_decode($raw, true);
if (!is_array($data) || !isset($data['markdown']) || !is_string($data['markdown'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid JSON payload']);
    exit;
}

$markdown = $data['markdown'];
if (trim($markdown) === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Report content cannot be empty']);
    exit;
}

$metadata = $data['metadata'] ?? [];
if (!is_array($metadata)) {
    $metadata = [];
}
$safeMetadata = [
    'appVersion' => substr(is_string($metadata['appVersion'] ?? null) ? $metadata['appVersion'] : '', 0, 40),
    'userAgent' => substr(is_string($metadata['userAgent'] ?? null) ? $metadata['userAgent'] : '', 0, 500),
    'viewport' => substr(is_string($metadata['viewport'] ?? null) ? $metadata['viewport'] : '', 0, 40),
];

$bytes = random_bytes(16);
$bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
$bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
$uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));

$reportsDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'reports';
if (!is_dir($reportsDir) && !mkdir($reportsDir, 0755, true)) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to create reports directory']);
    exit;
}

$reportDir = $reportsDir . DIRECTORY_SEPARATOR . $uuid;
if (!mkdir($reportDir, 0755)) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to create report directory']);
    exit;
}

$payload = json_encode([
    'id' => $uuid,
    'markdown' => $markdown,
    'metadata' => $safeMetadata,
    'createdAt' => gmdate('c'),
], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);

if ($payload === false || file_put_contents($reportDir . DIRECTORY_SEPARATOR . 'report.json', $payload, LOCK_EX) === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to save report']);
    exit;
}

http_response_code(201);
echo json_encode(['id' => $uuid]);
