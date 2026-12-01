import type { Metadata } from "next";
import AuthScreen from "../AuthScreen";

export const metadata:Metadata={title:"Log in — Tracevia",description:"Log in to your Tracevia AML screening and KYC workspace.",alternates:{canonical:"/login"}};

export default function LoginPage(){return <AuthScreen key="login" mode="login"/>}
