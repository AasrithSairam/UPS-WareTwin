package com.waretwin.api;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
public class ServerInfoController {
    @GetMapping("/api/server-info")
    public Map<String, String> info() {
        String ip = "localhost";
        try {
            for (NetworkInterface nic : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!nic.isUp() || nic.isLoopback() || nic.isVirtual()) continue;
                for (InetAddress a : Collections.list(nic.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) {
                        ip = a.getHostAddress();
                        if (ip.startsWith("192.168.")) return Map.of("ip", ip);
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return Map.of("ip", ip);
    }
}