//! Megamind OS Scope Guard crate (Stage 3 skeleton).
//! Full target parsing, DNS pinning, and policy matching are implemented in Stage 5.

/// Global network state matching ARCHITECTURE.md Section 3.5.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GlobalNetworkMode {
    Airgapped,
    PassiveOnly,
    AuthorisedActive,
}

/// Tool network classification matching capability-manifest.schema.json.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ToolNetworkMode {
    PassiveLocal,
    PassivePublic,
    ActiveTarget,
}

/// Fail-closed pre-check verifying whether global network mode permits a tool class.
/// ActiveTarget additionally requires Case scope matching (implemented in Stage 5).
pub fn is_mode_permitted(global: GlobalNetworkMode, tool: ToolNetworkMode) -> bool {
    match (global, tool) {
        (_, ToolNetworkMode::PassiveLocal) => true,
        (GlobalNetworkMode::Airgapped, _) => false,
        (GlobalNetworkMode::PassiveOnly, ToolNetworkMode::PassivePublic) => true,
        (GlobalNetworkMode::PassiveOnly, ToolNetworkMode::ActiveTarget) => false,
        (GlobalNetworkMode::AuthorisedActive, ToolNetworkMode::PassivePublic) => true,
        (GlobalNetworkMode::AuthorisedActive, ToolNetworkMode::ActiveTarget) => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn airgapped_blocks_all_networked_modes() {
        assert!(is_mode_permitted(GlobalNetworkMode::Airgapped, ToolNetworkMode::PassiveLocal));
        assert!(!is_mode_permitted(GlobalNetworkMode::Airgapped, ToolNetworkMode::PassivePublic));
        assert!(!is_mode_permitted(GlobalNetworkMode::Airgapped, ToolNetworkMode::ActiveTarget));
    }

    #[test]
    fn passive_only_blocks_active_target() {
        assert!(is_mode_permitted(GlobalNetworkMode::PassiveOnly, ToolNetworkMode::PassivePublic));
        assert!(!is_mode_permitted(GlobalNetworkMode::PassiveOnly, ToolNetworkMode::ActiveTarget));
    }
}
