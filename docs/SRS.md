# SOFTWARE REQUIREMENTS SPECIFICATION

## Linux-Based Open RAN and 5G Network Management, Simulation and Orchestration Platform

**Document Version:** 1.0  
**Project Category:** Telecom Network Management and Orchestration  
**Implementation Platform:** Linux  
**Backend:** Node.js + Express.js  
**Frontend:** React.js  
**Programming Language:** JavaScript  
**Database:** PostgreSQL  
**Development Approach:** Modular, service-oriented and AI-free

---

# 1. INTRODUCTION

## 1.1 Purpose

The purpose of this project is to develop a centralized Linux-based platform for managing, monitoring, simulating and orchestrating modern telecom network infrastructure.

The platform will integrate Linux networking, 5G Core, Open RAN, network slicing, network simulation, Non-Terrestrial Networks (NTN), telecom security and cloud-native infrastructure.

The system will provide a web-based dashboard through which administrators and network operators can monitor network components, configure network resources, manage telecom services, execute simulations and identify security threats.

The project will use deterministic algorithms, predefined policies, mathematical calculations and rule-based automation. It will not require Machine Learning or Artificial Intelligence models.

## 1.2 Project Objectives

The main objectives are:

1. Develop a centralized platform for telecom network management.
2. Integrate Linux network configuration and resource management.
3. Integrate and manage a 5G Core network using Open5GS.
4. Provide monitoring and management capabilities for Open RAN components.
5. Implement network slicing and resource allocation using conventional algorithms.
6. Integrate NS-3 for network simulation and performance evaluation.
7. Implement NTN satellite communication planning and link-budget calculations.
8. Monitor network traffic and security events using Zeek.
9. Integrate Docker and Kubernetes for infrastructure management.
10. Provide real-time network monitoring, alerts and reporting.

## 1.3 Project Scope

The system will act as a centralized management and orchestration platform over existing Linux and telecom technologies.

It will provide the management interfaces and integration logic required to control and monitor the underlying technologies.

The project will not independently implement complete 5G Core, O-RAN protocol stacks, network simulators or container orchestration systems.

Instead, it will integrate established technologies through their supported APIs, command-line interfaces, service interfaces and protocols.

## 1.4 Definitions and Abbreviations

| Term | Description |
|---|---|
| O-RAN | Open Radio Access Network |
| RIC | RAN Intelligent Controller |
| Near-RT RIC | Near Real-Time RAN Intelligent Controller |
| Non-RT RIC | Non-Real-Time RAN Intelligent Controller |
| xApp | Application running on Near-RT RIC |
| rApp | Application running on Non-RT RIC |
| 5GC | 5G Core |
| AMF | Access and Mobility Management Function |
| SMF | Session Management Function |
| UPF | User Plane Function |
| NTN | Non-Terrestrial Network |
| QoS | Quality of Service |
| SDR | Software Defined Radio |
| NS-3 | Network Simulator 3 |
| API | Application Programming Interface |
| RBAC | Role-Based Access Control |
| UE | User Equipment |

---

# 2. OVERALL DESCRIPTION

## 2.1 Product Perspective

The platform will be a centralized web application running on Linux.

It will communicate with network infrastructure and telecom software through a backend orchestration layer.

The application will contain independent management modules responsible for different network components.

The overall system will consist of five major layers:

1. Presentation Layer
2. Application and API Layer
3. Management and Orchestration Layer
4. Telecom and Infrastructure Layer
5. Linux Operating System and Hardware Layer

## 2.2 System Architecture

### Layer 1: Presentation Layer

**Technology: React.js**

Responsibilities:

- Provide a web-based dashboard.
- Display network topology and component status.
- Display Linux system and network statistics.
- Provide 5G Core management interfaces.
- Provide Open RAN management interfaces.
- Configure and monitor network slices.
- Configure and execute network simulations.
- Display NTN planning results.
- Display security alerts.
- Display container and Kubernetes status.
- Generate reports.

### Layer 2: Application and API Layer

**Technology: Node.js + Express.js**

Responsibilities:

- Handle HTTP requests.
- Authenticate and authorize users.
- Validate incoming requests.
- Expose REST APIs.
- Manage WebSocket connections.
- Coordinate management modules.
- Execute background operations.
- Handle errors and operation status.
- Maintain audit logs.

### Layer 3: Management and Orchestration Layer

This layer shall contain the following modules:

1. Authentication and User Management Module
2. Linux Network Management Module
3. 5G Core Management Module
4. Open RAN Management Module
5. Network Slice Management Module
6. Network Simulation Module
7. NTN Planning Module
8. Security Management Module
9. Container and Kubernetes Management Module
10. Performance Monitoring Module
11. Reporting Module

### Layer 4: Telecom and Infrastructure Layer

This layer shall integrate:

- Linux networking utilities.
- Open5GS.
- Compatible Open RAN RIC and RAN implementations.
- NS-3.
- Zeek.
- nftables.
- Docker.
- Kubernetes.
- Prometheus.
- Grafana.

### Layer 5: Operating System and Hardware Layer

The application shall run on Linux and interact with its networking stack, processes, services, storage and hardware resources.

Linux networking capabilities shall be accessed through controlled system utilities and APIs.

## 2.3 User Classes

### Administrator

- Manage user accounts.
- Configure network infrastructure.
- Manage telecom components.
- Control application configuration.
- Manage containers and deployments.
- Review audit logs.
- Perform privileged operations.

### Network Operator

- Monitor network components.
- Manage network slices.
- Execute simulations.
- Monitor security events.
- Review performance metrics.
- Manage authorized network configurations.

### Viewer

- View dashboards.
- Monitor network status.
- View simulation results.
- View reports and security alerts.
- Cannot perform configuration or privileged operations.

## 2.4 Operating Environment

The system shall operate in the following environment:

| Component | Proposed technology |
|---|---|
| Operating System | Ubuntu Server LTS |
| Frontend | React.js |
| Backend | Node.js + Express.js |
| Programming Language | JavaScript |
| Database | PostgreSQL |
| Real-time Communication | WebSocket |
| Cache / Job Queue | Redis, when required |
| Network Management | iproute2, tc, nftables |
| 5G Core | Open5GS |
| Open RAN | Compatible RAN and RIC implementation |
| Simulation | NS-3 |
| Security Monitoring | Zeek |
| Containerization | Docker |
| Orchestration | Kubernetes |
| Monitoring | Prometheus and Grafana |

---

# 3. FUNCTIONAL REQUIREMENTS

## FR-01: User Authentication and Access Management

The system shall:

- FR-01.1: Allow registered users to log in using valid credentials.
- FR-01.2: Support Administrator, Network Operator and Viewer roles.
- FR-01.3: Implement role-based access control.
- FR-01.4: Allow administrators to create, update and deactivate user accounts.
- FR-01.5: Allow users to log out securely.
- FR-01.6: Maintain records of important user activities.
- FR-01.7: Protect user credentials using secure password hashing.
- FR-01.8: Restrict privileged operations to authorized users.

**Priority:** High.

## FR-02: Linux Network Infrastructure Management

The system shall:

- FR-02.1: Display available Linux network interfaces.
- FR-02.2: Display interface state, IP address, MAC address and traffic statistics.
- FR-02.3: Create and manage Linux network namespaces.
- FR-02.4: Create and configure virtual Ethernet pairs.
- FR-02.5: Create and manage Linux bridges.
- FR-02.6: Configure VLAN interfaces.
- FR-02.7: Display and manage routing information.
- FR-02.8: Configure traffic control policies using Linux tc.
- FR-02.9: Display network bandwidth and packet statistics.
- FR-02.10: Perform network connectivity tests.
- FR-02.11: Maintain network configuration history.
- FR-02.12: Validate network configuration before applying changes.
- FR-02.13: Display the result of each network operation.

**Priority:** Critical.

## FR-03: 5G Core Network Management

The system shall integrate with Open5GS and shall:

- FR-03.1: Display the operational status of available 5G Core network functions.
- FR-03.2: Monitor AMF, SMF, UPF, AUSF, UDM, UDR, NRF and other supported functions.
- FR-03.3: Display service health information.
- FR-03.4: Display service logs.
- FR-03.5: Allow authorized administrators to start, stop and restart supported services.
- FR-03.6: Manage subscriber configurations through supported interfaces.
- FR-03.7: Display registered UE information when available.
- FR-03.8: Monitor PDU session status when available.
- FR-03.9: Display connectivity failures and service errors.
- FR-03.10: Monitor user-plane connectivity.
- FR-03.11: Maintain records of important Core network operations.

**Priority:** Critical.

## FR-04: Open RAN Management

The system shall:

- FR-04.1: Display the status of available O-RAN components.
- FR-04.2: Monitor O-CU, O-DU and O-RU components where supported.
- FR-04.3: Integrate with a compatible RIC implementation.
- FR-04.4: Monitor Near-RT RIC and Non-RT RIC availability.
- FR-04.5: Support deployment and management of compatible xApps and rApps.
- FR-04.6: Display available RAN performance metrics.
- FR-04.7: Monitor supported O-RAN interfaces such as E2, A1 and O1.
- FR-04.8: Allow configuration of predefined RAN policies.
- FR-04.9: Maintain RAN configuration history.
- FR-04.10: Execute deterministic control policies through compatible RIC applications.

**Priority:** High.

**Constraint:** xApps and rApps must follow the supported application framework and interfaces of the selected RIC. ML-based applications are excluded.

## FR-05: Network Slicing and Resource Management

The system shall:

- FR-05.1: Allow operators to create and configure logical network slices.
- FR-05.2: Support eMBB, URLLC and mMTC-oriented slice profiles.
- FR-05.3: Configure slice-specific QoS parameters.
- FR-05.4: Configure bandwidth allocation policies.
- FR-05.5: Support priority-based resource allocation.
- FR-05.6: Implement Round Robin scheduling.
- FR-05.7: Support Weighted Fair Queuing or another selected scheduling algorithm.
- FR-05.8: Support admission control based on configured resource limits.
- FR-05.9: Monitor resource utilization for each configured slice.
- FR-05.10: Generate alerts when resource thresholds are exceeded.
- FR-05.11: Allow authorized operators to modify and delete slices.
- FR-05.12: Maintain slice configuration history.

**Priority:** High.

## FR-06: Network Simulation Management

The system shall integrate with NS-3 and shall:

- FR-06.1: Allow users to create network simulation scenarios.
- FR-06.2: Configure network nodes and communication links.
- FR-06.3: Configure network topology.
- FR-06.4: Configure traffic patterns.
- FR-06.5: Configure mobility parameters where supported.
- FR-06.6: Configure simulation duration and parameters.
- FR-06.7: Execute simulation scenarios.
- FR-06.8: Display simulation execution status.
- FR-06.9: Collect throughput, latency and packet-loss metrics.
- FR-06.10: Display simulation results using graphs and tables.
- FR-06.11: Save simulation configurations and results.
- FR-06.12: Allow comparison between saved simulation scenarios.
- FR-06.13: Display simulation errors and execution logs.

**Priority:** High.

## FR-07: NTN Network Planning

The system shall:

- FR-07.1: Allow users to configure satellite network scenarios.
- FR-07.2: Support LEO, MEO and GEO satellite parameters.
- FR-07.3: Configure satellite and ground-station locations.
- FR-07.4: Calculate satellite communication link budgets.
- FR-07.5: Calculate path loss and estimated received signal power.
- FR-07.6: Estimate propagation delay.
- FR-07.7: Estimate coverage and link availability using configured assumptions.
- FR-07.8: Allow comparison of different satellite configurations.
- FR-07.9: Generate NTN planning reports.

**Priority:** Medium.

## FR-08: Telecom Security Monitoring

The system shall:

- FR-08.1: Integrate with Zeek for network traffic monitoring.
- FR-08.2: Collect supported network connection and protocol logs.
- FR-08.3: Display DNS, HTTP and other available protocol activity.
- FR-08.4: Detect configured security conditions using predefined rules.
- FR-08.5: Generate alerts when suspicious conditions are identified.
- FR-08.6: Maintain security alert history.
- FR-08.7: Allow operators to acknowledge and classify alerts.
- FR-08.8: Support STRIDE-based threat modelling.
- FR-08.9: Integrate with nftables for authorized firewall rule management.
- FR-08.10: Maintain security configuration history.
- FR-08.11: Display security event details and related network information.

**Priority:** High.

**Constraint:** Zeek will be used for traffic analysis and event generation. Firewall enforcement will be performed through nftables or an explicitly integrated response mechanism. Zeek will not automatically block traffic by itself.

## FR-09: Container and Kubernetes Management

The system shall:

- FR-09.1: Display available Docker containers.
- FR-09.2: Display container status and resource usage.
- FR-09.3: Allow authorized users to start, stop and restart containers.
- FR-09.4: Display container logs.
- FR-09.5: Integrate with Kubernetes when a cluster is configured.
- FR-09.6: Display Kubernetes node and pod status.
- FR-09.7: Display deployments and services.
- FR-09.8: Support authorized scaling operations.
- FR-09.9: Display deployment failures and resource information.
- FR-09.10: Maintain deployment history.
- FR-09.11: Display container and cluster health information.

**Priority:** High.

## FR-10: Network Performance Monitoring

The system shall:

- FR-10.1: Monitor network throughput.
- FR-10.2: Monitor latency and packet loss where measurable.
- FR-10.3: Monitor CPU and memory utilization.
- FR-10.4: Monitor disk usage.
- FR-10.5: Monitor network interface utilization.
- FR-10.6: Display real-time monitoring information.
- FR-10.7: Store historical performance metrics.
- FR-10.8: Allow operators to configure alert thresholds.
- FR-10.9: Integrate with Prometheus and Grafana where appropriate.
- FR-10.10: Generate performance reports.
- FR-10.11: Display component availability and health status.

**Priority:** Critical.

## FR-11: Quantum-Safe Security and Optimization Research

This module shall be an optional research extension.

The system may:

- FR-11.1: Integrate selected standardized post-quantum cryptographic implementations.
- FR-11.2: Measure cryptographic execution time.
- FR-11.3: Measure communication overhead and key or certificate sizes where applicable.
- FR-11.4: Compare selected cryptographic configurations.
- FR-11.5: Generate benchmarking reports.
- FR-11.6: Provide an optional interface for evaluating quantum optimization algorithms.

**Priority:** Optional.

## FR-12: Reporting and System Administration

The system shall:

- FR-12.1: Provide a centralized system dashboard.
- FR-12.2: Display the operational status of integrated components.
- FR-12.3: Generate network performance reports.
- FR-12.4: Generate simulation reports.
- FR-12.5: Generate security reports.
- FR-12.6: Export reports in PDF or CSV format.
- FR-12.7: Maintain user activity and configuration audit logs.
- FR-12.8: Provide system configuration management.
- FR-12.9: Support database backup and restoration.
- FR-12.10: Display system-level notifications and alerts.

**Priority:** High.

---

# 4. NON-FUNCTIONAL REQUIREMENTS

## NFR-01: Performance

- Normal dashboard pages should load within 3 seconds under the defined test workload.
- Monitoring information should update at a configurable interval.
- Long-running simulations and deployments shall execute asynchronously.
- Long-running operations shall not block the main API event loop.
- The backend shall support concurrent monitoring and management requests.

## NFR-02: Security

- The backend shall implement role-based access control.
- Privileged operations shall require authorization.
- The Node.js application shall not run as root.
- Privileged Linux operations shall use a restricted helper or controlled service.
- Passwords shall be stored using secure password hashing.
- Sensitive configuration data shall not be exposed in application logs.
- Important configuration changes shall be audited.
- API inputs shall be validated before execution.
- System commands shall use safe argument-based execution rather than constructing shell commands from untrusted user input.

## NFR-03: Reliability

- The system shall detect failures of integrated services.
- Failed operations shall return meaningful error information.
- Background operations shall maintain execution status.
- Monitoring services shall recover according to configured policies.
- Database backup and recovery mechanisms shall be provided.

## NFR-04: Scalability

- The application shall follow modular architecture.
- New management modules shall be integrable without redesigning the entire application.
- Background workers shall support long-running operations.
- The monitoring system shall support increasing numbers of metrics and managed components.

## NFR-05: Maintainability

- The backend shall use modular JavaScript architecture.
- Each management module shall be independently testable.
- APIs shall follow consistent request and response structures.
- Configuration shall be separated from application code.
- The application shall maintain logs for debugging and auditing.
- Common functionality shall be implemented as reusable services.

## NFR-06: Portability

- The application shall target a supported Linux distribution.
- The development environment shall support Docker-based testing.
- Environment-specific settings shall be externalized.
- Deployment instructions shall be provided.

## NFR-07: Interoperability

- Integration shall use documented APIs and supported protocols.
- The platform shall integrate compatible versions of Open5GS, RIC, NS-3, Zeek and Kubernetes.
- Unsupported interfaces shall be reported clearly.
- Integration failures shall not crash unrelated management modules.

## NFR-08: Usability

- The dashboard shall display clear component status indicators.
- Configuration forms shall validate user input.
- Destructive operations shall require confirmation.
- Error messages shall explain the failed operation.
- Related management functions shall be organized into separate dashboard modules.

---

# 5. EXTERNAL INTERFACE REQUIREMENTS

## 5.1 User Interface

The frontend shall provide the following pages:

1. Login Page
2. Overview Dashboard
3. Linux Network Management
4. 5G Core Management
5. Open RAN Management
6. Network Slicing
7. NS-3 Simulation
8. NTN RF Planning
9. Security Monitoring
10. Container and Kubernetes Management
11. Performance Monitoring
12. Reports and Administration

## 5.2 Software Interfaces

| Component | Integration |
|---|---|
| Linux networking | iproute2, netlink, tc and nftables |
| 5G Core | Open5GS-supported interfaces |
| Open RAN | Compatible RIC and O-RAN interfaces |
| Simulation | NS-3 execution and result files |
| Security | Zeek logs and event interfaces |
| Firewall | nftables |
| Containers | Docker API |
| Kubernetes | Kubernetes API |
| Monitoring | Prometheus and Grafana |
| Database | PostgreSQL |

## 5.3 Communication Interfaces

- HTTPS for frontend-to-backend communication.
- REST APIs for management operations.
- WebSocket for real-time monitoring.
- Supported O-RAN interfaces for RIC integration.
- Supported service interfaces for 5G Core management.
- Internal background-job communication for long-running operations.

---

# 6. SYSTEM MODULES

## 6.1 Authentication Module

Responsibilities:

- User login and logout.
- Session or token management.
- Role verification.
- User administration.
- Access control.

## 6.2 Linux Network Manager

Responsibilities:

- Network interface monitoring.
- Namespace management.
- Virtual Ethernet configuration.
- Bridge and VLAN management.
- Routing configuration.
- Traffic control.
- Connectivity testing.

## 6.3 5G Core Manager

Responsibilities:

- Open5GS integration.
- Network-function status monitoring.
- Service management.
- Subscriber management.
- UE and session monitoring.
- Core network logs.

## 6.4 Open RAN Manager

Responsibilities:

- RAN component monitoring.
- RIC integration.
- xApp and rApp lifecycle management.
- RAN policy configuration.
- Interface monitoring.

## 6.5 Network Slice Manager

Responsibilities:

- Slice creation and configuration.
- QoS policy management.
- Bandwidth allocation.
- Priority scheduling.
- Resource monitoring.
- Admission control.

## 6.6 Simulation Manager

Responsibilities:

- Simulation scenario creation.
- NS-3 execution.
- Simulation process management.
- Result collection.
- Performance analysis.
- Scenario comparison.

## 6.7 NTN Planning Manager

Responsibilities:

- Satellite configuration.
- Ground-station configuration.
- Link-budget calculation.
- Propagation-delay calculation.
- Coverage estimation.
- Planning reports.

## 6.8 Security Manager

Responsibilities:

- Zeek integration.
- Log collection.
- Rule-based detection.
- Security alerts.
- STRIDE threat modelling.
- nftables integration.

## 6.9 Container and Kubernetes Manager

Responsibilities:

- Container monitoring.
- Container lifecycle operations.
- Kubernetes integration.
- Pod and deployment management.
- Resource monitoring.
- Deployment logs.

## 6.10 Monitoring Manager

Responsibilities:

- Metric collection.
- Metric storage integration.
- Real-time updates.
- Threshold monitoring.
- Alert generation.
- Historical monitoring.

## 6.11 Reporting Manager

Responsibilities:

- Report generation.
- PDF and CSV export.
- Audit log access.
- Historical report retrieval.

---

# 7. DATA REQUIREMENTS

The application shall maintain the following major data entities.

| Entity | Description |
|---|---|
| Users | User authentication information |
| Roles | User authorization roles |
| Network Interfaces | Linux interface information |
| Network Configurations | Namespace, bridge, VLAN and routing information |
| Core Components | 5G Core component information |
| RAN Components | Open RAN component information |
| Network Slices | Slice configuration and QoS policies |
| Simulations | NS-3 scenario configurations |
| Simulation Results | Simulation metrics and output |
| NTN Scenarios | Satellite and ground-station configurations |
| Security Events | Security alerts and event records |
| Containers | Container and deployment information |
| Performance Metrics | Historical network and system statistics |
| Audit Logs | User activities and configuration changes |
| Reports | Generated report metadata |

PostgreSQL shall store structured application information. Prometheus or another suitable monitoring database may be used for time-series metrics.

---

# 8. USE CASES

## UC-01: Monitor Linux Network Infrastructure

**Actor:** Network Operator

1. Operator logs into the platform.
2. Operator opens Linux Network Management.
3. System retrieves available network interfaces.
4. System displays interface status, IP addresses and traffic statistics.
5. Operator selects an interface.
6. System displays detailed interface information.

**Expected Result:** Current Linux network status is displayed.

## UC-02: Create a Linux Network Namespace

**Actor:** Administrator

1. Administrator opens Linux Network Management.
2. Administrator selects Create Namespace.
3. Administrator enters the namespace name.
4. Backend validates the request.
5. Linux Network Manager executes the authorized operation.
6. System verifies the result.
7. Dashboard displays the new namespace.

**Expected Result:** A Linux network namespace is created and its status is recorded.

## UC-03: Monitor the 5G Core

**Actor:** Network Operator

1. Operator opens 5G Core Management.
2. Backend communicates with the Open5GS environment.
3. System retrieves supported service information.
4. Dashboard displays the status of available network functions.
5. Operator selects a network function to view logs.

**Expected Result:** The operational status of integrated 5G Core functions is displayed.

## UC-04: Configure a Network Slice

**Actor:** Network Operator

1. Operator opens Network Slicing.
2. Operator selects Create Slice.
3. Operator provides slice type and QoS parameters.
4. System validates resource limits.
5. Slice Manager applies supported configurations to integrated components.
6. System records the operation.
7. Dashboard displays the slice status.

**Expected Result:** A supported network slice configuration is created.

## UC-05: Execute a Network Simulation

**Actor:** Network Operator

1. Operator opens the Simulation module.
2. Operator creates a simulation scenario.
3. Operator configures nodes, links and traffic parameters.
4. Operator submits the simulation.
5. Simulation Manager invokes NS-3.
6. System collects simulation output.
7. Dashboard displays simulation results.

**Expected Result:** Simulation results are generated and stored.

## UC-06: Identify a Security Event

**Actor:** Network Operator

1. Zeek collects network traffic events.
2. Security Manager reads available Zeek logs.
3. Rule engine checks configured security conditions.
4. System generates an alert when a rule matches.
5. Operator reviews the alert.
6. Operator acknowledges the event.

**Expected Result:** The security event is recorded and displayed.

## UC-07: Manage a Container

**Actor:** Administrator

1. Administrator opens Container Management.
2. System retrieves container information.
3. Administrator selects a container.
4. Administrator requests an authorized operation.
5. System validates permissions.
6. Container Manager performs the operation.
7. Dashboard displays the resulting status.

**Expected Result:** Container operation is executed and recorded.

## UC-08: Generate a Performance Report

**Actor:** Network Operator

1. Operator opens Performance Monitoring.
2. Operator selects a monitoring period.
3. System retrieves available historical metrics.
4. Reporting Manager generates a report.
5. Operator exports the report.

**Expected Result:** A performance report is generated and exported.

---

# 9. SYSTEM CONSTRAINTS AND ASSUMPTIONS

1. The platform shall operate on Linux.
2. The application backend shall be developed using JavaScript and Node.js.
3. The frontend shall be developed using React.js.
4. Open5GS shall provide the 5G Core implementation.
5. A compatible RAN and UE or simulator environment shall be required for actual end-to-end 5G session demonstrations.
6. A compatible RIC and RAN implementation shall be required for real O-RAN integration.
7. NS-3 functionality shall depend on the selected version and supported simulation modules.
8. NTN functionality shall initially focus on planning and mathematical simulation.
9. Real NTN operation requires appropriate satellite and RF infrastructure.
10. Kubernetes functionality shall require a configured Kubernetes cluster.
11. Privileged Linux operations shall use restricted permissions and controlled execution.
12. The system shall not require ML or AI models.
13. The system shall use existing telecom tools rather than independently reimplementing their complete protocol stacks.

---

# 10. FEATURES OUTSIDE THE PROJECT SCOPE

The following capabilities are excluded:

- Machine Learning-based traffic prediction.
- Reinforcement-learning-based RAN control.
- ML-based anomaly detection.
- Predictive network failure detection.
- Learning-based autonomous resource optimization.
- AI-based handover optimization.
- Training or deployment of custom ML models.

The system may use:

- Rule-based detection.
- Threshold-based alerts.
- Round Robin scheduling.
- Weighted Fair Queuing.
- Priority-based scheduling.
- Admission control.
- Mathematical optimization.
- Statistical calculations.
- Deterministic automation.

---

# 11. ACCEPTANCE CRITERIA

The project will be considered functionally complete when:

1. Users can authenticate and access role-appropriate functions.
2. Linux network interfaces can be monitored.
3. Network namespaces and virtual network components can be managed.
4. The system can integrate with a running Open5GS deployment and display supported component status.
5. The system can connect to a compatible RIC/RAN environment and display supported information.
6. Network slice profiles can be configured and validated against defined resource policies.
7. NS-3 simulations can be submitted and their results displayed.
8. NTN link-budget calculations can be executed using user-provided parameters.
9. Zeek events can be collected and rule-based security alerts generated.
10. Docker containers can be monitored and managed.
11. A configured Kubernetes cluster can be monitored and managed.
12. Network and system performance metrics can be displayed.
13. Audit logs and reports can be generated.
14. The platform can perform its defined functions without ML models.

A dashboard displaying mock component data alone shall not count as successful integration with the corresponding real telecom component.

---

# 12. IMPLEMENTATION PHASES

## Phase 1: Linux Infrastructure Management

- Linux networking fundamentals.
- Network namespaces.
- Virtual Ethernet pairs.
- Bridges and VLANs.
- Routing and traffic control.
- Node.js backend integration.
- React dashboard.

## Phase 2: 5G Core Integration

- Open5GS installation.
- Core network-function monitoring.
- Subscriber management.
- UE and PDU session integration using a compatible test environment.

## Phase 3: Open RAN Integration

- Select compatible RAN implementation.
- Select compatible RIC implementation.
- Integrate RAN monitoring.
- Develop deterministic xApp/rApp functionality.

## Phase 4: Network Slicing

- Slice configuration.
- QoS policies.
- Priority scheduling.
- Resource monitoring.
- Admission control.

## Phase 5: Network Simulation and NTN

- NS-3 integration.
- Simulation scenario management.
- Performance analysis.
- NTN link-budget calculations.
- Coverage estimation.

## Phase 6: Security

- Zeek integration.
- Rule-based security detection.
- STRIDE threat modelling.
- nftables integration.
- Security audit logging.

## Phase 7: Cloud-Native Infrastructure

- Docker integration.
- Kubernetes integration.
- Container monitoring.
- Deployment management.

## Phase 8: Final Integration

- Centralized dashboard.
- Real-time monitoring.
- Reports and audit logs.
- Integration testing.
- System testing.
- Documentation and deployment.

---

# 13. EXPECTED OUTCOME

The final outcome will be a centralized Linux-based telecom network management, simulation and orchestration platform.

The platform will integrate 5G Core, Open RAN, network slicing, network simulation, NTN planning, security monitoring and cloud-native infrastructure.

It will demonstrate how modern telecom infrastructure can be monitored, configured, simulated and orchestrated through a unified JavaScript-based management application.

The system will use deterministic algorithms and established networking technologies without depending on Machine Learning or Artificial Intelligence models.
