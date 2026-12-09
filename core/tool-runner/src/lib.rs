//! Megamind OS Sandboxed Tool Runner crate (Stage 3 skeleton).
//! Bubblewrap execution and SHA-256 capture are implemented in Stage 5.

/// Structured execution command avoiding shell string interpolation.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExecCommand {
    pub program: String,
    pub args: Vec<String>,
}

impl ExecCommand {
    /// Reject empty program names or shell wrappers at construction time.
    pub fn new(program: impl Into<String>, args: Vec<String>) -> Result<Self, &'static str> {
        let program = program.into();
        if program.trim().is_empty() {
            return Err("program cannot be empty");
        }
        if matches!(program.as_str(), "sh" | "/bin/sh" | "bash" | "/bin/bash") {
            return Err("shell wrappers are forbidden");
        }
        Ok(Self { program, args })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_shell_invocations() {
        assert!(ExecCommand::new("/bin/sh", vec!["-c".into(), "id".into()]).is_err());
        assert!(ExecCommand::new("bash", vec![]).is_err());
        assert!(ExecCommand::new("", vec![]).is_err());
    }

    #[test]
    fn accepts_direct_binary_exec() {
        let cmd = ExecCommand::new("yara", vec!["--version".into()]);
        assert!(cmd.is_ok());
    }
}
