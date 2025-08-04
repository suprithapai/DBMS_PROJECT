<?php
// --- api.php ---
// Main backend API for the Student Project Management System

// --- CONFIGURATION & HEADERS ---
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Access-Control-Max-Age: 3600");
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// --- DATABASE CONNECTION ---
$servername = "localhost";
$username = "root";
$password = "";
$dbname = "project_management_db";

try {
    $conn = new mysqli($servername, $username, $password, $dbname);
    if ($conn->connect_error) {
        throw new Exception("Connection failed: " . $conn->connect_error);
    }
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['message' => 'Database connection error: ' . $e->getMessage()]);
    exit();
}

// --- API ROUTING ---
$request_uri = $_SERVER['REQUEST_URI'];
$path = parse_url($request_uri, PHP_URL_PATH);
$path_parts = explode('/', trim($path, '/'));
$endpoint = end($path_parts);
$method = $_SERVER['REQUEST_METHOD'];
$data = json_decode(file_get_contents("php://input"));

switch ($endpoint) {
    case 'login':
        handle_login($conn, $data);
        break;
    case 'admin-dashboard':
        handle_admin_dashboard($conn);
        break;
    case 'student-dashboard':
        handle_student_dashboard($conn);
        break;
    case 'teams':
        handle_teams($conn, $method, $data);
        break;
    case 'students':
        handle_students($conn);
        break;
    default:
        http_response_code(404);
        echo json_encode(['message' => 'Endpoint not found.']);
        break;
}

// --- HANDLER FUNCTIONS ---

function handle_login($conn, $data) {
    if (empty($data->user_id) || empty($data->password)) {
        http_response_code(400);
        echo json_encode(['message' => 'Login ID and password are required.']);
        return;
    }
    $sql = "SELECT user_id, full_name, role, team_id FROM users WHERE user_id = ? AND password = ?";
    $stmt = $conn->prepare($sql);
    $stmt->bind_param("ss", $data->user_id, $data->password);
    $stmt->execute();
    $result = $stmt->get_result();
    if ($user = $result->fetch_assoc()) {
        http_response_code(200);
        echo json_encode(['message' => 'Login successful.', 'user' => $user]);
    } else {
        http_response_code(401);
        echo json_encode(['message' => 'Invalid credentials.']);
    }
    $stmt->close();
}

function handle_admin_dashboard($conn) {
    $sql = "SELECT t.id, t.team_name, t.project_title, t.project_status, t.marks, GROUP_CONCAT(u.full_name SEPARATOR ', ') as members FROM teams t LEFT JOIN users u ON t.id = u.team_id AND u.role = 'student' GROUP BY t.id ORDER BY t.id ASC";
    $result = $conn->query($sql);
    $teams = [];
    while ($row = $result->fetch_assoc()) {
        $teams[] = $row;
    }
    http_response_code(200);
    echo json_encode($teams);
}

function handle_student_dashboard($conn) {
    $team_id = isset($_GET['team_id']) ? intval($_GET['team_id']) : 0;
    if ($team_id === 0) {
        http_response_code(400);
        echo json_encode(['message' => 'Team ID is required.']);
        return;
    }
    $sql = "SELECT t.team_name, t.project_title, t.project_status, t.marks, GROUP_CONCAT(u.full_name SEPARATOR ', ') as members FROM teams t JOIN users u ON t.id = u.team_id WHERE t.id = ? GROUP BY t.id";
    $stmt = $conn->prepare($sql);
    $stmt->bind_param("i", $team_id);
    $stmt->execute();
    $result = $stmt->get_result();
    if ($team_data = $result->fetch_assoc()) {
        http_response_code(200);
        echo json_encode($team_data);
    } else {
        http_response_code(404);
        echo json_encode(['message' => 'Team data not found.']);
    }
    $stmt->close();
}

function handle_students($conn) {
    $team_id = isset($_GET['team_id']) ? intval($_GET['team_id']) : null;
    $unassigned = isset($_GET['unassigned']);

    $sql = "SELECT user_id, full_name, team_id FROM users WHERE role = 'student'";
    $params = [];
    $types = '';

    if ($unassigned) {
        $sql .= " AND team_id IS NULL";
    } else if ($team_id !== null) {
        $sql .= " AND team_id = ?";
        $params[] = $team_id;
        $types .= 'i';
    }

    $stmt = $conn->prepare($sql);
    if ($stmt === false) {
        http_response_code(500);
        echo json_encode(['message' => 'SQL prepare failed: ' . $conn->error]);
        return;
    }

    if (!empty($params)) {
        $stmt->bind_param($types, ...$params);
    }

    if (!$stmt->execute()) {
        http_response_code(500);
        echo json_encode(['message' => 'SQL execute failed: ' . $stmt->error]);
        $stmt->close();
        return;
    }

    $result = $stmt->get_result();
    $students = [];
    while ($row = $result->fetch_assoc()) {
        $students[] = $row;
    }
    http_response_code(200);
    echo json_encode($students);
    $stmt->close();
}

function handle_teams($conn, $method, $data) {
    $id = isset($_GET['id']) ? intval($_GET['id']) : null;

    switch ($method) {
        case 'POST': // Add new team
            $conn->begin_transaction();
            try {
                $sql = "INSERT INTO teams (team_name, project_title) VALUES (?, ?)";
                $stmt = $conn->prepare($sql);
                $stmt->bind_param("ss", $data->team_name, $data->project_title);
                $stmt->execute();
                $new_team_id = $conn->insert_id;
                $stmt->close();

                if (!empty($data->student_ids) && is_array($data->student_ids)) {
                    $placeholders = implode(',', array_fill(0, count($data->student_ids), '?'));
                    $types = 'i' . str_repeat('s', count($data->student_ids));
                    $sql_update = "UPDATE users SET team_id = ? WHERE user_id IN ($placeholders)";
                    $stmt_update = $conn->prepare($sql_update);
                    $stmt_update->bind_param($types, $new_team_id, ...$data->student_ids);
                    $stmt_update->execute();
                    $stmt_update->close();
                }
                $conn->commit();
                http_response_code(201);
                echo json_encode(['message' => 'Team created successfully.']);
            } catch (Exception $e) {
                $conn->rollback();
                http_response_code(500);
                echo json_encode(['message' => 'Failed to create team: ' . $e->getMessage()]);
            }
            break;

        case 'PUT': // Update team
            if ($id === null) { http_response_code(400); echo json_encode(['message' => 'Team ID required.']); return; }
            $conn->begin_transaction();
            try {
                $sql = "UPDATE teams SET project_title = ?, project_status = ?, marks = ? WHERE id = ?";
                $stmt = $conn->prepare($sql);
                $stmt->bind_param("ssii", $data->project_title, $data->project_status, $data->marks, $id);
                $stmt->execute();
                $stmt->close();

                $sql_reset = "UPDATE users SET team_id = NULL WHERE team_id = ?";
                $stmt_reset = $conn->prepare($sql_reset);
                $stmt_reset->bind_param("i", $id);
                $stmt_reset->execute();
                $stmt_reset->close();

                if (!empty($data->student_ids) && is_array($data->student_ids)) {
                    $placeholders = implode(',', array_fill(0, count($data->student_ids), '?'));
                    $types = 'i' . str_repeat('s', count($data->student_ids));
                    $sql_update = "UPDATE users SET team_id = ? WHERE user_id IN ($placeholders)";
                    $stmt_update = $conn->prepare($sql_update);
                    $stmt_update->bind_param($types, $id, ...$data->student_ids);
                    $stmt_update->execute();
                    $stmt_update->close();
                }
                $conn->commit();
                http_response_code(200);
                echo json_encode(['message' => 'Team updated successfully.']);
            } catch (Exception $e) {
                $conn->rollback();
                http_response_code(500);
                echo json_encode(['message' => 'Failed to update team: ' . $e->getMessage()]);
            }
            break;

        case 'DELETE': // Delete team
            if ($id === null) { http_response_code(400); echo json_encode(['message' => 'Team ID required.']); return; }
            $conn->begin_transaction();
            try {
                $sql_update_users = "UPDATE users SET team_id = NULL WHERE team_id = ?";
                $stmt_update = $conn->prepare($sql_update_users);
                $stmt_update->bind_param("i", $id);
                $stmt_update->execute();
                $stmt_update->close();
                $sql_delete_team = "DELETE FROM teams WHERE id = ?";
                $stmt_delete = $conn->prepare($sql_delete_team);
                $stmt_delete->bind_param("i", $id);
                $stmt_delete->execute();
                $stmt_delete->close();
                $conn->commit();
                http_response_code(200);
                echo json_encode(['message' => 'Team deleted successfully.']);
            } catch (Exception $e) {
                $conn->rollback();
                http_response_code(500);
                echo json_encode(['message' => 'Failed to delete team: ' . $e->getMessage()]);
            }
            break;
            
        case 'GET': // Fetch a single team's details for editing
            if ($id === null) { http_response_code(400); echo json_encode(['message' => 'Team ID required.']); return; }
            $sql = "SELECT id, team_name, project_title, project_status, marks FROM teams WHERE id = ?";
            $stmt = $conn->prepare($sql);
            $stmt->bind_param("i", $id);
            $stmt->execute();
            $result = $stmt->get_result();
            if ($team = $result->fetch_assoc()) {
                http_response_code(200);
                echo json_encode($team);
            } else {
                http_response_code(404);
                echo json_encode(['message' => 'Team not found.']);
            }
            $stmt->close();
            break;
    }
}

$conn->close();
