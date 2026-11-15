/**
 * Legacy MUI badge — prefer Navbar/NotificationDrawer.
 * Kept for any leftover imports; uses the shared unread + mark-read hooks.
 */
import { useState } from 'react';
import {
  Badge,
  IconButton,
  Tooltip,
  Menu,
  MenuItem,
  Typography,
  Box,
  Divider,
} from '@mui/material';
import { Notifications as NotificationsIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import {
  useMarkAllAsRead,
  useUnreadCount,
} from '../../hooks/useNotifications';

const NotificationBadge = ({ onNavigateToNotifications }) => {
  const navigate = useNavigate();
  const [anchorEl, setAnchorEl] = useState(null);
  const { data } = useUnreadCount({ refetchInterval: false, refetchOnMount: false });
  const unreadCount = data?.data?.unreadCount || 0;
  const markAllAsRead = useMarkAllAsRead();

  const handleClose = () => setAnchorEl(null);

  return (
    <>
      <Tooltip title="Notifications">
        <IconButton
          onClick={(event) => setAnchorEl(event.currentTarget)}
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        >
          <Badge badgeContent={unreadCount} color="error" max={99}>
            <NotificationsIcon />
          </Badge>
        </IconButton>
      </Tooltip>

      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleClose}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
      >
        <Box sx={{ px: 2, py: 1.5 }}>
          <Typography variant="subtitle1" fontWeight={600}>
            Notifications
          </Typography>
          {unreadCount > 0 ? (
            <Typography
              variant="body2"
              color="primary"
              sx={{ cursor: 'pointer', mt: 0.5 }}
              onClick={() => {
                markAllAsRead.mutate();
                handleClose();
              }}
            >
              Mark all as read ({unreadCount})
            </Typography>
          ) : (
            <Typography variant="body2" color="text.secondary">
              You are up to date
            </Typography>
          )}
        </Box>
        <Divider />
        <MenuItem
          onClick={() => {
            handleClose();
            if (onNavigateToNotifications) onNavigateToNotifications();
            else navigate('/notifications');
          }}
        >
          View all notifications
        </MenuItem>
      </Menu>
    </>
  );
};

export default NotificationBadge;
