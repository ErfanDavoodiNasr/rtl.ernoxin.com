<?php
// Zero-database immutable share endpoint for cPanel.
// Exact duplicate content reuses its existing UUID under a filesystem lock.

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function isUuidV4(string $value): bool
{
    return preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $value) === 1;
}

function makeUuidV4(): string
{
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
    $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
}

function protectShareIndex(string $baseDir): bool
{
    $htaccessPath = $baseDir . DIRECTORY_SEPARATOR . '.htaccess';
    $existing = is_file($htaccessPath) ? @file_get_contents($htaccessPath) : false;
    if ($existing === false) return false;

    $rule = "\n# Keep the internal de-duplication index and temporary files private\n" .
        "<FilesMatch \"^(\\.share-index|content\\.json\\.tmp-)\">\n" .
        "    Require all denied\n" .
        "</FilesMatch>\n";
    if (strpos($existing, '^(\\.share-index') === false) {
        if (@file_put_contents($htaccessPath, $rule, FILE_APPEND | LOCK_EX) === false) return false;
    }
    return true;
}

function rebuildShareIndex(string $baseDir): array
{
    $index = [];
    $entries = @scandir($baseDir);
    if ($entries === false) return $index;

    foreach ($entries as $entry) {
        if (!isUuidV4($entry)) continue;
        $shareDir = $baseDir . DIRECTORY_SEPARATOR . $entry;
        if (is_link($shareDir) || !is_dir($shareDir)) continue;

        $contentPath = $shareDir . DIRECTORY_SEPARATOR . 'content.json';
        if (!is_file($contentPath) || is_link($contentPath)) continue;
        $rawShare = @file_get_contents($contentPath);
        if ($rawShare === false) continue;
        $share = json_decode($rawShare, true);
        if (!is_array($share) || ($share['id'] ?? null) !== $entry || !is_string($share['content'] ?? null)) continue;

        $hash = hash('sha256', $share['content']);
        if (!isset($index[$hash])) $index[$hash] = $entry;
    }
    return $index;
}

function readShareIndex(string $indexPath, string $baseDir): array
{
    $rawIndex = is_file($indexPath) && !is_link($indexPath) ? @file_get_contents($indexPath) : false;
    if ($rawIndex !== false) {
        $decoded = json_decode($rawIndex, true);
        if (is_array($decoded) && ($decoded['version'] ?? null) === 1 && is_array($decoded['byContent'] ?? null)) {
            $valid = [];
            foreach ($decoded['byContent'] as $hash => $id) {
                if (is_string($hash) && preg_match('/^[a-f0-9]{64}$/', $hash) === 1 && is_string($id) && isUuidV4($id)) {
                    $valid[$hash] = $id;
                }
            }
            return [$valid, false];
        }
    }
    return [rebuildShareIndex($baseDir), true];
}

function writeShareIndex(string $indexPath, array $byContent): bool
{
    $json = json_encode(['version' => 1, 'byContent' => (object)$byContent], JSON_UNESCAPED_SLASHES);
    if ($json === false) return false;

    $temporaryPath = $indexPath . '.tmp-' . bin2hex(random_bytes(8));
    if (@file_put_contents($temporaryPath, $json, LOCK_EX) === false) {
        @unlink($temporaryPath);
        return false;
    }
    @chmod($temporaryPath, 0600);
    if (!@rename($temporaryPath, $indexPath)) {
        @unlink($temporaryPath);
        return false;
    }
    @chmod($indexPath, 0600);
    return true;
}

function writeShareContent(string $baseDir, string $id, string $content): bool
{
    $shareDir = $baseDir . DIRECTORY_SEPARATOR . $id;
    if (is_link($shareDir)) return false;
    if (!is_dir($shareDir) && !@mkdir($shareDir, 0755, true) && !is_dir($shareDir)) return false;

    $indexPath = $shareDir . DIRECTORY_SEPARATOR . 'index.html';
    if (!file_exists($indexPath) && @file_put_contents($indexPath, '', LOCK_EX) === false) return false;

    $targetPath = $shareDir . DIRECTORY_SEPARATOR . 'content.json';
    if (is_link($targetPath)) return false;
    if (is_file($targetPath)) {
        $existingRaw = @file_get_contents($targetPath);
        $existing = $existingRaw === false ? null : json_decode($existingRaw, true);
        return is_array($existing) && ($existing['id'] ?? null) === $id && ($existing['content'] ?? null) === $content;
    }

    $payload = json_encode([
        'id' => $id,
        'content' => $content,
        'createdAt' => gmdate('c'),
    ], JSON_UNESCAPED_UNICODE);
    if ($payload === false) return false;

    $temporaryPath = $targetPath . '.tmp-' . bin2hex(random_bytes(8));
    if (@file_put_contents($temporaryPath, $payload, LOCK_EX) === false) {
        @unlink($temporaryPath);
        return false;
    }
    @chmod($temporaryPath, 0644);
    if (!@rename($temporaryPath, $targetPath)) {
        @unlink($temporaryPath);
        return false;
    }
    @chmod($targetPath, 0644);
    return true;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, ['error' => 'Method not allowed']);
}

$maxBytes = 2 * 1024 * 1024;
$raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
if ($raw === false || strlen($raw) === 0) {
    respond(400, ['error' => 'Empty request body']);
}
if (strlen($raw) > $maxBytes) {
    respond(413, ['error' => 'Content exceeds maximum allowed size']);
}

$data = json_decode($raw, true);
if (!is_array($data) || !isset($data['content']) || !is_string($data['content'])) {
    respond(400, ['error' => 'Invalid JSON payload']);
}

$content = $data['content'];
if (trim($content) === '') {
    respond(400, ['error' => 'Content cannot be empty']);
}

$baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'shares';
if (!is_dir($baseDir) && !@mkdir($baseDir, 0755, true) && !is_dir($baseDir)) {
    respond(500, ['error' => 'Failed to create shares root directory']);
}

// Shares remain publicly addressable by UUID; the internal hash index is denied.
$htaccessPath = $baseDir . DIRECTORY_SEPARATOR . '.htaccess';
if (!file_exists($htaccessPath)) {
    $htaccess = "Options -Indexes\n" .
        "<FilesMatch \"\\.(php|php5|php7|php8|phtml|pl|py|jsp|asp|sh|cgi)$\">\n" .
        "    Require all denied\n" .
        "</FilesMatch>\n" .
        "<IfModule mod_headers.c>\n" .
        "    Header set X-Content-Type-Options \"nosniff\"\n" .
        "</IfModule>\n";
    if (@file_put_contents($htaccessPath, $htaccess, LOCK_EX) === false) {
        respond(500, ['error' => 'Failed to protect shares directory']);
    }
}
if (!protectShareIndex($baseDir)) {
    respond(500, ['error' => 'Failed to protect share index']);
}
$rootIndexPath = $baseDir . DIRECTORY_SEPARATOR . 'index.html';
if (!file_exists($rootIndexPath) && @file_put_contents($rootIndexPath, '', LOCK_EX) === false) {
    respond(500, ['error' => 'Failed to protect shares directory']);
}

$lockPath = $baseDir . DIRECTORY_SEPARATOR . '.share-index.lock';
if (is_link($lockPath)) {
    respond(500, ['error' => 'Failed to lock share index']);
}
$lockHandle = @fopen($lockPath, 'c');
if ($lockHandle === false || !flock($lockHandle, LOCK_EX)) {
    if (is_resource($lockHandle)) fclose($lockHandle);
    respond(500, ['error' => 'Failed to lock share index']);
}
@chmod($lockPath, 0600);

$indexPath = $baseDir . DIRECTORY_SEPARATOR . '.share-index.json';
[$byContent, $wasRebuilt] = readShareIndex($indexPath, $baseDir);
if ($wasRebuilt && !writeShareIndex($indexPath, $byContent)) {
    respond(500, ['error' => 'Failed to rebuild share index']);
}

$contentHash = hash('sha256', $content);
if (isset($byContent[$contentHash])) {
    $existingId = $byContent[$contentHash];
    $existingDir = $baseDir . DIRECTORY_SEPARATOR . $existingId;
    $existingPath = $existingDir . DIRECTORY_SEPARATOR . 'content.json';
    $existingRaw = !is_link($existingDir) && is_file($existingPath) && !is_link($existingPath)
        ? @file_get_contents($existingPath)
        : false;
    $existing = $existingRaw === false ? null : json_decode($existingRaw, true);
    if (is_array($existing) && ($existing['id'] ?? null) === $existingId && ($existing['content'] ?? null) === $content) {
        respond(200, ['id' => $existingId, 'url' => '/?s=' . $existingId, 'reused' => true]);
    }

    // Recover a valid index entry left just before a process interruption.
    if (!is_dir($baseDir . DIRECTORY_SEPARATOR . $existingId) || !file_exists($existingPath)) {
        if (writeShareContent($baseDir, $existingId, $content)) {
            respond(201, ['id' => $existingId, 'url' => '/?s=' . $existingId, 'reused' => false]);
        }
    }

    unset($byContent[$contentHash]);
    if (!writeShareIndex($indexPath, $byContent)) {
        respond(500, ['error' => 'Failed to repair share index']);
    }
}

$newId = makeUuidV4();
$byContent[$contentHash] = $newId;
if (!writeShareIndex($indexPath, $byContent)) {
    respond(500, ['error' => 'Failed to update share index']);
}
if (!writeShareContent($baseDir, $newId, $content)) {
    unset($byContent[$contentHash]);
    writeShareIndex($indexPath, $byContent);
    respond(500, ['error' => 'Failed to save share']);
}

respond(201, ['id' => $newId, 'url' => '/?s=' . $newId, 'reused' => false]);
