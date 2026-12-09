# Process states
A process moves from New to Ready when admitted. The scheduler dispatches a Ready process to Running. A Running process moves to Waiting when it requests I/O. When I/O completes, the process moves from Waiting to Ready. A Running process returns to Ready when preempted or moves to Terminated when it exits.

# Scheduling metrics
Example turnaround times: Job A: 8 ms, Job B: 11 ms, Job C: 15 ms. Turnaround time measures the time from arrival to completion.
